-- Bordet's shared profiles, groups, restaurant lists, ratings and invitations.
-- Apply this migration in the Supabase SQL editor or with the Supabase CLI.

-- Older Bordet schema drafts used these table names with a different shape.
-- Replace only those legacy tables when they are empty; never discard old data.
do $$
begin
  if to_regclass('public.restaurants') is not null
     and not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'restaurants' and column_name = 'owner_id'
     ) then
    if exists (select 1 from public.restaurants limit 1) then
      raise exception 'Legacy public.restaurants contains data; export or migrate those rows before continuing';
    end if;
    drop table public.restaurants cascade;
  end if;

  if to_regclass('public.group_members') is not null
     and not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'group_members' and column_name = 'role'
     ) then
    if exists (select 1 from public.group_members limit 1) then
      raise exception 'Legacy public.group_members contains data; export or migrate those rows before continuing';
    end if;
    drop table public.group_members cascade;
  end if;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'nb')),
  created_at timestamptz not null default now()
);

-- Upgrade an existing profile table without removing any profile rows.
alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists avatar_url text,
  add column if not exists preferred_language text not null default 'en',
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.dining_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  description text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id integer generated always as identity primary key,
  group_id uuid not null references public.dining_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid references public.dining_groups(id) on delete cascade,
  external_place_id text,
  name text not null check (length(btrim(name)) between 1 and 160),
  cuisine text not null default '',
  address text not null default '',
  neighborhood text not null default '',
  note text not null default '',
  status text not null default 'want_to_try' check (status in ('want_to_try', 'visited')),
  image_url text,
  image_attribution text,
  image_license text,
  image_license_url text,
  image_source_url text,
  website_url text,
  map_url text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now()
);

alter table public.restaurants
  add column if not exists image_attribution text,
  add column if not exists image_license text,
  add column if not exists image_license_url text,
  add column if not exists image_source_url text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create index if not exists restaurants_owner_id_idx on public.restaurants(owner_id);
create index if not exists restaurants_group_id_idx on public.restaurants(group_id);

create table if not exists public.restaurant_ratings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score integer not null check (score between 1 and 6),
  comment text,
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table if not exists public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.dining_groups(id) on delete cascade,
  invited_email text not null check (invited_email = lower(btrim(invited_email))),
  invitation_token uuid not null unique,
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz
);

create index if not exists group_invitations_email_idx on public.group_invitations(invited_email);

create or replace function public.is_group_member(target_group_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_owner(target_group_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.dining_groups
    where id = target_group_id and created_by = auth.uid()
  );
$$;

create or replace function public.add_group_creator_as_owner()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

drop trigger if exists dining_groups_add_creator on public.dining_groups;
create trigger dining_groups_add_creator
after insert on public.dining_groups
for each row execute function public.add_group_creator_as_owner();

create or replace function public.create_profile_for_auth_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url, preferred_language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'avatar_url',
    case when new.raw_user_meta_data ->> 'preferred_language' = 'nb' then 'nb' else 'en' end
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        avatar_url = excluded.avatar_url,
        preferred_language = excluded.preferred_language;
  return new;
end;
$$;

create or replace function public.prevent_restaurant_reassignment()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.group_id is distinct from old.group_id then
    raise exception 'Restaurants cannot be moved between personal and group lists';
  end if;
  if old.owner_id <> auth.uid() and new.owner_id <> old.owner_id then
    raise exception 'Only the restaurant owner may transfer ownership';
  end if;
  return new;
end;
$$;

drop trigger if exists restaurants_protect_scope on public.restaurants;
create trigger restaurants_protect_scope
before update of owner_id, group_id on public.restaurants
for each row execute function public.prevent_restaurant_reassignment();

drop trigger if exists auth_user_profile on auth.users;
create trigger auth_user_profile
after insert or update of raw_user_meta_data on auth.users
for each row execute function public.create_profile_for_auth_user();

insert into public.profiles (id, full_name, avatar_url, preferred_language)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  raw_user_meta_data ->> 'avatar_url',
  case when raw_user_meta_data ->> 'preferred_language' = 'nb' then 'nb' else 'en' end
from auth.users
on conflict (id) do nothing;

create or replace function public.accept_group_invitation(invitation_token uuid)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  invite public.group_invitations%rowtype;
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null or current_email = '' then
    raise exception 'Sign in before accepting an invitation';
  end if;

  select * into invite
  from public.group_invitations gi
  where gi.invitation_token = $1
    and lower(gi.invited_email) = current_email
    and gi.accepted_at is null
    and gi.expires_at > now()
  for update;

  if invite.id is null then
    raise exception 'This invitation is invalid, expired, or belongs to another email address';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (invite.group_id, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;

  update public.group_invitations
  set accepted_at = now()
  where id = invite.id;

  return invite.group_id;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in before deleting your account';
  end if;
  update public.restaurants as restaurant
  set owner_id = group_record.created_by
  from public.dining_groups as group_record
  where restaurant.group_id = group_record.id
    and restaurant.owner_id = auth.uid()
    and group_record.created_by <> auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_group_owner(uuid) from public;
revoke all on function public.accept_group_invitation(uuid) from public;
revoke all on function public.delete_my_account() from public;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_owner(uuid) to authenticated;
grant execute on function public.accept_group_invitation(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

alter table public.profiles enable row level security;
alter table public.dining_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_ratings enable row level security;
alter table public.group_invitations enable row level security;

-- Make reruns from the Supabase SQL editor safe after a partially completed run.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select * from (values
      ('profiles', 'Profiles visible to self and group members'),
      ('profiles', 'Users update their own profile'),
      ('dining_groups', 'Members read their groups'),
      ('dining_groups', 'Authenticated users create groups'),
      ('dining_groups', 'Owners update their groups'),
      ('dining_groups', 'Owners delete their groups'),
      ('group_members', 'Members read group membership'),
      ('group_members', 'Members leave and owners manage membership'),
      ('restaurants', 'Users read their own and shared restaurants'),
      ('restaurants', 'Users add personal or group restaurants'),
      ('restaurants', 'Owners and group members update restaurants'),
      ('restaurants', 'Owners and group members delete restaurants'),
      ('restaurant_ratings', 'Members read ratings for accessible restaurants'),
      ('restaurant_ratings', 'Users add their own restaurant ratings'),
      ('restaurant_ratings', 'Users update their own restaurant ratings'),
      ('restaurant_ratings', 'Users delete their own restaurant ratings'),
      ('group_invitations', 'Group members create invitations'),
      ('group_invitations', 'Inviters and invitees read invitations'),
      ('group_invitations', 'Group owners manage invitations')
    ) as policies(table_name, policy_name)
  loop
    execute format('drop policy if exists %I on public.%I', existing_policy.policy_name, existing_policy.table_name);
  end loop;
end;
$$;

create policy "Profiles visible to self and group members"
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1 from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);

create policy "Users update their own profile"
on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

create policy "Members read their groups"
on public.dining_groups for select to authenticated
using (public.is_group_member(id));

create policy "Authenticated users create groups"
on public.dining_groups for insert to authenticated
with check (created_by = auth.uid());

create policy "Owners update their groups"
on public.dining_groups for update to authenticated
using (public.is_group_owner(id)) with check (public.is_group_owner(id));

create policy "Owners delete their groups"
on public.dining_groups for delete to authenticated
using (public.is_group_owner(id));

create policy "Members read group membership"
on public.group_members for select to authenticated
using (user_id = auth.uid() or public.is_group_member(group_id));

create policy "Members leave and owners manage membership"
on public.group_members for delete to authenticated
using (
  user_id <> (select group_record.created_by from public.dining_groups as group_record where group_record.id = group_members.group_id)
  and (user_id = auth.uid() or public.is_group_owner(group_id))
);

create policy "Users read their own and shared restaurants"
on public.restaurants for select to authenticated
using (owner_id = auth.uid() or (group_id is not null and public.is_group_member(group_id)));

create policy "Users add personal or group restaurants"
on public.restaurants for insert to authenticated
with check (
  owner_id = auth.uid()
  and (group_id is null or public.is_group_member(group_id))
);

create policy "Owners and group members update restaurants"
on public.restaurants for update to authenticated
using (owner_id = auth.uid() or (group_id is not null and public.is_group_member(group_id)))
with check (owner_id = auth.uid() or (group_id is not null and public.is_group_member(group_id)));

create policy "Owners and group members delete restaurants"
on public.restaurants for delete to authenticated
using (owner_id = auth.uid() or (group_id is not null and public.is_group_member(group_id)));

create policy "Members read ratings for accessible restaurants"
on public.restaurant_ratings for select to authenticated
using (
  exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id
      and (r.owner_id = auth.uid() or (r.group_id is not null and public.is_group_member(r.group_id)))
  )
);

create policy "Users add their own restaurant ratings"
on public.restaurant_ratings for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id
      and (r.owner_id = auth.uid() or (r.group_id is not null and public.is_group_member(r.group_id)))
  )
);

create policy "Users update their own restaurant ratings"
on public.restaurant_ratings for update to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id
      and (r.owner_id = auth.uid() or (r.group_id is not null and public.is_group_member(r.group_id)))
  )
);

create policy "Users delete their own restaurant ratings"
on public.restaurant_ratings for delete to authenticated
using (user_id = auth.uid());

create policy "Group members create invitations"
on public.group_invitations for insert to authenticated
with check (
  invited_by = auth.uid()
  and public.is_group_member(group_id)
  and accepted_at is null
  and invited_email = lower(btrim(invited_email))
  and expires_at > now()
  and expires_at <= now() + interval '8 days'
);

create policy "Inviters and invitees read invitations"
on public.group_invitations for select to authenticated
using (
  invited_by = auth.uid()
  or lower(invited_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

create policy "Group owners manage invitations"
on public.group_invitations for delete to authenticated
using (public.is_group_owner(group_id) or invited_by = auth.uid());

do $$
declare
  target_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach target_table in array array['profiles', 'dining_groups', 'group_members', 'restaurants', 'restaurant_ratings'] loop
      if not exists (
        select 1 from pg_publication_tables pt
        where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public' and pt.tablename = target_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', target_table);
      end if;
    end loop;
  end if;
end;
$$;
