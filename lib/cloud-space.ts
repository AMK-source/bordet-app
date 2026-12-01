import type { SupabaseClient } from "@supabase/supabase-js";

export type RestaurantRecord = {
  id: string;
  externalPlaceId?: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  note: string;
  status: "Want to try" | "Been there";
  rating?: number;
  ratingAverage?: number;
  ratingCount?: number;
  ratingDetails?: Array<{ name: string; score: number }>;
  color: string;
  symbol: string;
  address?: string;
  websiteUrl?: string;
  imageUrl?: string;
  imageAttribution?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourceUrl?: string;
  mapUrl?: string;
  latitude?: number;
  longitude?: number;
};

export type GroupMemberRecord = {
  id: string;
  name: string;
  email: string;
  role: "owner" | "member";
};

export type DiningGroupRecord = {
  id: string;
  name: string;
  members: GroupMemberRecord[];
  restaurants: RestaurantRecord[];
};

export async function loadCloudSpace(client: SupabaseClient, userId: string) {
  const membershipResult = await client
    .from("group_members")
    .select("group_id, role")
    .eq("user_id", userId);
  if (membershipResult.error) throw membershipResult.error;

  const memberships = membershipResult.data ?? [];
  const groupIds = memberships.map((membership) => membership.group_id as string);
  const [groupResult, personalRestaurantsResult, groupRestaurantsResult, profileResult, memberResult] = await Promise.all([
    groupIds.length
      ? client.from("dining_groups").select("id, name, created_by").in("id", groupIds)
      : Promise.resolve({ data: [], error: null }),
    client.from("restaurants").select("*").eq("owner_id", userId).is("group_id", null).order("created_at", { ascending: false }),
    groupIds.length
      ? client.from("restaurants").select("*").in("group_id", groupIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    client.from("profiles").select("id, full_name, avatar_url, preferred_language"),
    groupIds.length
      ? client.from("group_members").select("group_id, user_id, role").in("group_id", groupIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  for (const result of [groupResult, personalRestaurantsResult, groupRestaurantsResult, profileResult, memberResult]) {
    if (result.error) throw result.error;
  }

  const restaurantRows = [...(personalRestaurantsResult.data ?? []), ...(groupRestaurantsResult.data ?? [])];
  const restaurantIds = restaurantRows.map((restaurant) => restaurant.id as string);
  const ratingResult = restaurantIds.length
    ? await client.from("restaurant_ratings").select("restaurant_id, user_id, score").in("restaurant_id", restaurantIds)
    : { data: [], error: null };
  if (ratingResult.error) throw ratingResult.error;

  const profileById = new Map((profileResult.data ?? []).map((profile) => [profile.id as string, profile]));
  const profileNameById = new Map<string, string>((profileResult.data ?? []).map((profile) => [
    String(profile.id),
    typeof profile.full_name === "string" ? profile.full_name : "",
  ]));
  const ratingRows = ratingResult.data ?? [];
  const restaurantById = new Map(restaurantRows.map((row) => [row.id as string, mapRestaurant(row, ratingRows, userId, profileNameById)]));
  const groupById = new Map((groupResult.data ?? []).map((group) => [group.id as string, {
    id: group.id as string,
    name: group.name as string,
    members: [] as GroupMemberRecord[],
    restaurants: [] as RestaurantRecord[],
  }]));

  for (const member of memberResult.data ?? []) {
    const group = groupById.get(member.group_id as string);
    if (!group) continue;
    const profile = profileById.get(member.user_id as string);
    group.members.push({
      id: member.user_id as string,
      name: (profile?.full_name as string) || "Bordet member",
      email: "",
      role: member.role === "owner" ? "owner" : "member",
    });
  }

  for (const row of groupRestaurantsResult.data ?? []) {
    const group = groupById.get(row.group_id as string);
    const restaurant = restaurantById.get(row.id as string);
    if (group && restaurant) group.restaurants.push(restaurant);
  }

  const personalRestaurants = (personalRestaurantsResult.data ?? [])
    .map((row) => restaurantById.get(row.id as string))
    .filter((restaurant): restaurant is RestaurantRecord => Boolean(restaurant));

  const ownProfile = profileById.get(userId);
  const preferredLanguage: "nb" | "en" = ownProfile?.preferred_language === "nb" ? "nb" : "en";
  return {
    restaurants: personalRestaurants,
    groups: [...groupById.values()],
    preferredLanguage,
    fullName: typeof ownProfile?.full_name === "string" ? ownProfile.full_name : "",
  };
}

export async function persistRestaurantChanges(
  client: SupabaseClient,
  userId: string,
  groupId: string | null,
  previous: RestaurantRecord[],
  next: RestaurantRecord[],
) {
  const previousById = new Map(previous.map((restaurant) => [restaurant.id, restaurant]));
  const nextById = new Map(next.map((restaurant) => [restaurant.id, restaurant]));
  const removedIds = previous.filter((restaurant) => !nextById.has(restaurant.id)).map((restaurant) => restaurant.id);
  const added = next.filter((restaurant) => !previousById.has(restaurant.id));
  const changedRatings = next.filter((restaurant) => {
    const old = previousById.get(restaurant.id);
    return old && old.rating !== restaurant.rating;
  });
  const changed = next.filter((restaurant) => {
    const old = previousById.get(restaurant.id);
    return old && restaurantFieldsChanged(old, restaurant);
  });

  if (removedIds.length) {
    const result = await client.from("restaurants").delete().in("id", removedIds);
    if (result.error) throw result.error;
  }

  if (added.length) {
    const result = await client.from("restaurants").insert(added.map((restaurant) => toRestaurantRow(restaurant, userId, groupId)));
    if (result.error) throw result.error;
  }

  for (const restaurant of changed) {
    const result = await client.from("restaurants").update(toRestaurantUpdate(restaurant, groupId)).eq("id", restaurant.id);
    if (result.error) throw result.error;
  }
  await persistRatings(client, userId, [...added, ...changedRatings]);
}

function mapRestaurant(row: Record<string, unknown>, ratings: Array<Record<string, unknown>>, userId: string, profileNames: Map<string, string>): RestaurantRecord {
  const restaurantRatings = ratings.filter((rating) => rating.restaurant_id === row.id);
  const ownRating = restaurantRatings.find((rating) => rating.user_id === userId)?.score;
  const scoreTotal = restaurantRatings.reduce((sum, rating) => sum + Number(rating.score || 0), 0);
  return {
    id: String(row.id),
    externalPlaceId: typeof row.external_place_id === "string" ? row.external_place_id : undefined,
    name: String(row.name ?? ""),
    cuisine: String(row.cuisine ?? ""),
    neighborhood: String(row.neighborhood ?? ""),
    note: String(row.note ?? ""),
    status: row.status === "visited" ? "Been there" : "Want to try",
    rating: typeof ownRating === "number" ? ownRating : undefined,
    ratingAverage: restaurantRatings.length ? scoreTotal / restaurantRatings.length : undefined,
    ratingCount: restaurantRatings.length,
    ratingDetails: restaurantRatings.map((rating) => ({
      name: profileNames.get(String(rating.user_id)) ?? "",
      score: Number(rating.score),
    })).filter((rating) => Number.isFinite(rating.score) && rating.score >= 1 && rating.score <= 6),
    color: "from-amber-100 via-orange-50 to-stone-50",
    symbol: "🍽️",
    address: typeof row.address === "string" ? row.address : undefined,
    websiteUrl: typeof row.website_url === "string" ? row.website_url : undefined,
    imageUrl: typeof row.image_url === "string" ? row.image_url : undefined,
    imageAttribution: typeof row.image_attribution === "string" ? row.image_attribution : undefined,
    imageLicense: typeof row.image_license === "string" ? row.image_license : undefined,
    imageLicenseUrl: typeof row.image_license_url === "string" ? row.image_license_url : undefined,
    imageSourceUrl: typeof row.image_source_url === "string" ? row.image_source_url : undefined,
    mapUrl: typeof row.map_url === "string" ? row.map_url : undefined,
    latitude: typeof row.latitude === "number" ? row.latitude : undefined,
    longitude: typeof row.longitude === "number" ? row.longitude : undefined,
  };
}

function toRestaurantRow(restaurant: RestaurantRecord, userId: string, groupId: string | null) {
  return {
    id: restaurant.id,
    owner_id: userId,
    group_id: groupId,
    external_place_id: restaurant.externalPlaceId ?? null,
    name: restaurant.name,
    cuisine: restaurant.cuisine,
    neighborhood: restaurant.neighborhood,
    note: restaurant.note,
    status: restaurant.status === "Been there" ? "visited" : "want_to_try",
    address: restaurant.address ?? "",
    website_url: restaurant.websiteUrl ?? null,
    image_url: restaurant.imageUrl ?? null,
    ...(restaurant.imageLicense ? {
      image_attribution: restaurant.imageAttribution ?? null,
      image_license: restaurant.imageLicense,
      image_license_url: restaurant.imageLicenseUrl ?? null,
      image_source_url: restaurant.imageSourceUrl ?? null,
    } : {}),
    map_url: restaurant.mapUrl ?? null,
    latitude: restaurant.latitude ?? null,
    longitude: restaurant.longitude ?? null,
  };
}

function toRestaurantUpdate(restaurant: RestaurantRecord, groupId: string | null) {
  const row = toRestaurantRow(restaurant, "", groupId);
  const { id, owner_id, ...values } = row;
  void id;
  void owner_id;
  return values;
}

async function persistRatings(client: SupabaseClient, userId: string, restaurants: RestaurantRecord[]) {
  for (const restaurant of restaurants) {
    if (restaurant.rating === undefined) {
      const result = await client.from("restaurant_ratings").delete().eq("restaurant_id", restaurant.id).eq("user_id", userId);
      if (result.error) throw result.error;
    } else {
      const result = await client.from("restaurant_ratings").upsert({
        restaurant_id: restaurant.id,
        user_id: userId,
        score: restaurant.rating,
      }, { onConflict: "restaurant_id,user_id" });
      if (result.error) throw result.error;
    }
  }
}

function restaurantFieldsChanged(left: RestaurantRecord, right: RestaurantRecord) {
  return left.name !== right.name || left.cuisine !== right.cuisine || left.neighborhood !== right.neighborhood ||
    left.note !== right.note || left.status !== right.status || left.address !== right.address ||
    left.websiteUrl !== right.websiteUrl || left.imageUrl !== right.imageUrl || left.mapUrl !== right.mapUrl ||
    left.imageAttribution !== right.imageAttribution || left.imageLicense !== right.imageLicense ||
    left.imageLicenseUrl !== right.imageLicenseUrl || left.imageSourceUrl !== right.imageSourceUrl ||
    left.latitude !== right.latitude || left.longitude !== right.longitude;
}
