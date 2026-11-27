# Bordet App

Restaurant bucket list and rating app for groups of friends.

## Features

- **Restaurant List** - Add places with cuisine, neighborhood, and a note; mark them as "want to try" or "visited"
- **Worldwide Restaurant Search** - Find OpenStreetMap-listed restaurants with address, map, website, and any listed photo metadata
- **Rating System** - Personal 1-6 scores and an automatically calculated average
- **Browser Persistence** - Keep the preview list across refreshes on the same browser
- **Welcome Screen** - Start each app visit with a photo-led welcome page; first-time visitors add their name
- **Mobile Navigation** - Use in-app tabs for lists, groups, search, and profile, with iOS safe-area support
- **Group List Preview** - Create groups, add member profile previews, and keep a group restaurant list in the current browser

The current list, user name, language choice, and group preview are stored in the browser and do not sync across people or devices. Adding a group member currently saves a local profile preview; it does not send an invitation. Live group sharing requires Supabase Auth and database credentials plus deployed database policies. Worldwide search uses OpenStreetMap data and may not include every restaurant; address, website, and photo coverage depends on what contributors have added. The welcome screen appears on every app visit; the first visit asks the user for a name. The interface is available in English and Norwegian Bokmål.

## Tech Stack

- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth)
- **ORM**: Drizzle ORM
- **Styling**: Tailwind CSS, shadcn/ui components
- **Validation**: Zod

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

The preview and worldwide restaurant search do not require Supabase credentials. Lists and group previews are stored in browser local storage. Supabase-backed accounts, invitations, and cross-device shared lists are not implemented yet.

## Project Structure

```
app/              # Next.js app directory
db/               # Database schema
lib/              # Utilities and helpers
components/       # React components
drizzle/          # Migration files
```

## Development

- `npm run dev` - Start dev server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run typecheck` - TypeScript type checking
- `npm run db:generate` - Generate migrations
- `npm run db:migrate` - Run migrations
