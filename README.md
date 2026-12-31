# Prayog

Booking Portal for Unmanned Systems Testing Facilities, by Drone Federation India. Organisations apply for a Test Site, its
items and a time slot in one application. A booking is confirmed after all approval steps of the Test Site, and any
payment, are complete.

## Stack

Next.js and React, with Supabase for the database (Postgres with PostGIS), sign-in and file storage, and MapLibre for maps.

## Setup

1. Install the packages with `npm install`.
2. Put the Supabase project URL and anon key in `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   ```

3. Start the portal with `npm run dev`.

The running portal needs only these two values.

## Database

Everything is in the `prayog` schema, which the public keys cannot reach. The app calls three functions in `public`:
`prayog_load`, `prayog_act` and `prayog_may_upload`.

The setup commands below also need `DATABASE_URL` in `.env.local`, and first-time setup needs `DEMO_PASSWORD`, the password
given to the demo accounts. Never commit either.

| Command | Effect |
|---|---|
| `npm run db:prayog` | First-time setup of an empty database with sample data. Stops if `prayog` already exists |
| `npm run db:prayog -- --check` | The same, run and then undone |
| `npm run db:prayog -- --api` | Reinstalls the functions and storage rules after editing `db/prayog/api.sql` or `storage.sql` |

Changes to an existing database are in `db/prayog/migrations/`, each with its undo script.

The `db:migrate`, `db:reset`, `db:schema` and `db:seed` scripts belong to the earlier portal. Do not run them.

## Code

| Path | Contents |
|---|---|
| `src/demo/ui` | Screens |
| `src/demo/server` | Sign-in, data loading and changes |
| `src/app/**/*.demo.tsx` | Routes. Only these files are built |
| `db/prayog` | Schema, functions, storage rules and migrations |
| `docs/data-model-prayog.md` | Data model |
| `docs/data-model-prayog-audit.md` | Gaps against the developer brief |

## Checks

`npx tsc --noEmit`, `npm run lint` and `npm run build`.
