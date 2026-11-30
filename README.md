# Bordet App

Restaurant bucket list and rating app for groups of friends.

## Features

- **Restaurant List** - Add places with cuisine, neighborhood, and a note; mark them as "want to try" or "visited"
- **Worldwide Restaurant Search** - Find OpenStreetMap-listed restaurants with address, map, and website; photos appear only when Wikimedia Commons provides license and attribution details
- **Rating System** - Personal 1-6 scores and an automatically calculated average
- **Cloud Accounts** - Sign up, sign in, reset a password, export account data, and delete an account with Supabase Auth
- **Shared Groups** - Keep group lists in Supabase, invite members with seven-day email links, and receive live list updates
- **Guest Persistence** - Keep a preview list across refreshes on the same browser when cloud accounts are not configured
- **Welcome Screen** - Start each app visit with a photo-led welcome page; first-time visitors add their name
- **Mobile App Mode** - Use in-app tabs, iOS safe-area support, an installable web app manifest, and app icons
- **Privacy Controls** - Read the app's data notice, download account data, and delete an account

Cloud accounts and shared groups require a Supabase project. Without its public URL/key and the included SQL migration, the app stays in guest mode and stores data only in the current browser. The selected search source is Photon plus OpenStreetMap's Overpass service: it works without a paid key and has global community coverage, but it is incomplete and can have public-service rate limits. Repeated nearby lookups for the same rounded area use a two-minute server fetch cache; global search results are cached for 15 minutes. This reduces duplicate upstream requests but is not a substitute for deployment-level rate limiting. Addresses and websites appear only where contributors supplied them. Photos appear only when Wikimedia Commons exposes a reuse license, and the app displays links to attribution and license details. Invitations open the user's mail app with a private, seven-day link; Bordet does not send the email itself. The welcome screen appears on each app visit, and first-time visitors enter a name. The interface is available in English and Norwegian Bokmål.

## Enable Cloud Accounts and Groups

1. Create a Supabase project and configure its Auth email templates, site URL, and allowed redirect URLs for the deployed Bordet domain and local development.
2. Copy `.env.local.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Set those variables in Vercel. Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` values are also supported. The privacy page publishes the project's configured contact email; set `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL` to override it. The app uses row-level security; never expose the Supabase secret/service-role key in a `NEXT_PUBLIC_` variable.
3. Apply `supabase/migrations/202611270001_live_groups.sql` in the Supabase SQL editor or with the Supabase CLI. The migration creates profiles, groups, restaurants, personal ratings, invitation acceptance, row-level security policies, and Realtime publication entries. It adds missing columns to an existing `profiles` table without removing profile rows. It replaces older `restaurants` and `group_members` tables only when they are empty; if either contains data, it stops so that data can be migrated deliberately. Restaurant rows include optional latitude and longitude coordinates.
4. Deploy the app. Create an account, then test group creation, invitation acceptance with the invited email, shared restaurant changes, export, and account deletion.

If the shared schema migration was already applied before restaurant coordinates were added, apply `supabase/migrations/202611300001_restaurant_coordinates.sql`. If it was applied before image license and credit fields were added, apply `supabase/migrations/202611300002_restaurant_photo_credits.sql`. Both migrations use `IF NOT EXISTS`, so they are safe to rerun.

See [Privacy and data](/privacy) for what the app stores. Before opening the service publicly, confirm the displayed privacy-contact address is monitored. In Vercel, open the project’s **Firewall** settings and add a rate-limit rule for requests whose path is `/api/restaurants/search`; start around 120 requests per minute per client IP and adjust after reviewing real traffic and the public Photon and Overpass service limits. Wikimedia Commons license and attribution details are shown with photos; review the obligations for the licenses your users choose to reuse.

## Tech Stack

- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **Backend**: Supabase PostgreSQL, Auth, and Realtime
- **Database tooling**: Drizzle ORM and Postgres.js
- **Icons**: Lucide React

## Getting Started

### Prerequisites

- Node.js 18+

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Guest preview and worldwide search work without Supabase credentials. With Supabase configured, authenticated users can sync lists and groups across devices. No cloud credentials are included in this repository.

## Project Structure

```
app/                     # Next.js pages, route handlers, and styles
db/                      # Drizzle schema
lib/                     # Supabase clients and cloud-space persistence
public/                  # PWA icons and welcome image
supabase/migrations/     # SQL setup and database migrations
```

## Development

- `npm run dev` - Start dev server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run typecheck` - TypeScript type checking
- `npm run db:generate` - Generate migrations
- `npm run db:migrate` - Run migrations
