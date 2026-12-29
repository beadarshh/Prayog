# Drone Parikshan Portal: data model and its usage

Extracted from `db/schema.sql`, `db/migrations/`, `scripts/` and `src/`. The migrations (`001_site_address`, `002_site_problems_text_cast`) are already folded into `schema.sql`, so `schema.sql` describes the current shape.

**Stack:** Supabase Postgres with PostGIS, `btree_gist` and `pgcrypto`; Supabase Auth; row-level security (RLS).

## Contents

1. [Overview](#1-overview)
2. [Tables](#2-tables)
3. [JSON column shapes](#3-json-column-shapes)
4. [Views](#4-views)
5. [Database functions](#5-database-functions)
6. [Access rules](#6-access-rules)
7. [Lifecycles](#7-lifecycles)
8. [Usage in the application](#8-usage-in-the-application)
9. [Usage matrix](#9-usage-matrix)

## 1. Overview

```mermaid
erDiagram
    AUTH_USERS ||--|| profiles : "is"
    orgs |o--o{ profiles : "employs"
    orgs ||--o{ drones : "owns (operator)"
    orgs ||--o{ sites : "owns (owner)"
    sites ||--o{ site_items : "has"
    orgs ||--o{ bookings : "makes (operator)"
    sites ||--o{ bookings : "receives"
    drones |o--o{ bookings : "flies"
    profiles |o--o{ bookings : "requested_by"
    bookings |o--o{ claims : "reserves"
    sites |o--o{ claims : "at"
    bookings ||--o{ approvals : "needs"
    orgs |o--o{ approvals : "decided by party"
    site_items |o..o{ claims : "resource_id (no FK)"
    airspaces |o..o{ claims : "resource_id (no FK)"
```

Nine tables, two views. An **organisation** is either an `operator` (has drones, makes bookings) or an `owner` (has testing sites). A **booking** reserves pads, airspace and items through **claims** and is confirmed through **approvals**.

## 2. Tables

All primary keys are `uuid`. All tables except `profiles` default it to `gen_random_uuid()`. All tables have `created_at timestamptz`.

### `orgs`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text, required | |
| `type` | text, required | `operator`, `owner` |
| `pan`, `gstin`, `address` | text | |
| `status` | text | `pending`, `approved` (default), `rejected`. New owners start `pending` |
| `review_note` | text | Administrator's reason |
| `reviewed_at` | timestamptz | |

### `profiles`

One row per Supabase Auth user.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK `auth.users`, delete cascades |
| `org_id` | uuid | FK `orgs`, set null on delete. Null for the administrator |
| `name` | text, required | |
| `mobile` | text | |
| `role` | text, required | `operator`, `owner`, `admin`. Also copied into the token's `app_metadata.role` |

### `drones`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `org_id` | uuid, required | FK `orgs`, cascade |
| `name` | text, required | |
| `category` | text | `aeroplane`, `rotorcraft` (default), `hybrid` |
| `sub_category` | text | `rpas` (default), `autonomous` |
| `drone_class` | text, required | `nano`, `micro`, `small`, `medium`, `large` |
| `mtow_kg`, `range_km` | numeric, required | `> 0` |
| `launch_type` | text | `vtol`, `hand`, `catapult`, `runway`. No longer used |

### `sites`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `org_id` | uuid, required | FK `orgs`, cascade. Indexed |
| `slug` | text, unique | Public address `/sites/<slug>` |
| `name` | text, required | |
| `state` | text | Used by the site filters |
| `address` | jsonb | See section 3 |
| `description` | text | |
| `boundary` | geometry(Polygon, 4326) | GiST index |
| `operating_area` | geometry(Polygon, 4326) | Flying area, inside the boundary |
| `hours`, `limits`, `branding` | jsonb | See section 3 |
| `status` | text | `draft` (default), `live` |
| `website_live` | boolean | Owner's website is published |
| `updated_at` | timestamptz | |

### `site_items`

Everything placed on a site: pads, runway and services.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `site_id` | uuid, required | FK `sites`, cascade. Indexed |
| `kind` | text, required | `pad`, `runway`, `genset`, `charging`, `room`, `meals`, `fuel_bay`, `parking`, `hangar`, `first_aid`, `other` |
| `mode` | text | `provided` (site offers it) or `brought_in` (operator brings it; geometry is the allowed zone) |
| `name` | text, required | |
| `geometry` | geometry(Geometry, 4326) | Point or polygon. GiST index |
| `stock` | integer | `>= 0`, default 1 |
| `unit` | text | For example `day`, `night`, `person` |
| `price` | numeric | `>= 0`, default 0 |
| `rules` | jsonb | See section 3 |

### `airspaces`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `source_id` | text, unique | `zone_id` from the source file |
| `name` | text, required | |
| `zone` | text, required | `green`, `yellow`, `red` |
| `geometry` | geometry(Polygon, 4326), required | GiST index |
| `floor_m`, `ceiling_m` | integer | Default 0 and 400 |

### `bookings`

One row per request, including its mock payment.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `reference_no` | text, unique | 10 random hex characters, upper case |
| `operator_org_id` | uuid, required | FK `orgs`, cascade. Indexed |
| `requested_by` | uuid | FK `profiles`, set null |
| `site_id` | uuid, required | FK `sites`, cascade. Indexed |
| `drone_id` | uuid | FK `drones`, set null |
| `period` | tstzrange, required | `[start, end)` |
| `flight_area` | geometry(Polygon, 4326) | Optional |
| `status` | text | `draft`, `pending_approval`, `approved`, `confirmed`, `completed`, `rejected`, `expired`, `cancelled` |
| `hold_expires_at` | timestamptz | Set while pending, 72 hours by default |
| `snapshot` | jsonb | Copy of site, drone and operator at request time |
| `total` | numeric | Sum of pad and item price x quantity |
| `payment_status` | text | `unpaid` (default), `paid` |
| `payment_ref`, `paid_at` | text, timestamptz | |
| `updated_at` | timestamptz | |

### `claims`

What a booking reserves.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `booking_id` | uuid | FK `bookings`, cascade. Null for owner blocks. Indexed |
| `site_id` | uuid | FK `sites`, cascade |
| `kind` | text, required | `pad`, `airspace`, `item`, `brought_in`, `block` |
| `resource_id` | uuid, required | `site_items.id` or `airspaces.id`. **No foreign key.** Indexed |
| `period` | tstzrange, required | |
| `altitude` | int4range | Default `[0, 100000)` |
| `quantity` | integer | `> 0`, default 1 |
| `placement` | geometry(Geometry, 4326) | Where a brought item goes |
| `status` | text | `held` (default), `confirmed`, `released` |
| `note` | text | |

**No double booking:** the `claims_no_overlap` exclusion constraint forbids two unreleased `pad`, `airspace` or `block` claims with the same `resource_id` and overlapping `period` and `altitude`. `item` stock is counted inside `place_hold` instead.

### `approvals`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `booking_id` | uuid, required | FK `bookings`, cascade. Indexed |
| `kind` | text, required | `owner`, `item`, `airspace_yellow`, `airspace_red` |
| `party_org_id` | uuid | FK `orgs`, set null. Who must decide |
| `status` | text | `pending` (default), `approved`, `rejected` |
| `conditions` | text | Unused |
| `note` | text | |
| `decided_by` | uuid | FK `profiles`, set null |
| `decided_at` | timestamptz | |

## 3. JSON column shapes

| Column | Shape | Written by | Read by |
|---|---|---|---|
| `sites.address` | `{line1, line2, city, pincode}` | `createSite`, `save_site` (cleaned by `cleanAddress`) | Site editor, site pages |
| `sites.hours` | `{days: [0..6], open: "06:00", close: "18:00"}` (0 = Sunday, India time) | `createSite`, `save_site` | `request_booking`, booking wizard, site lists |
| `sites.limits` | `{max_mtow_kg, categories[], altitude_cap_m, flight_modes[], night}` | `createSite`, `save_site` | `request_booking`, `droneFit`, `limitsSummary` |
| `sites.branding` | `{logo, hero, colour, tagline, about, contact_email, contact_phone, address, website_url}` | `saveWebsite` (cleaned by `cleanBranding`) | Hosted website, admin site page |
| `site_items.rules` | `{lead_time_h, approval: "required", max_quantity, max_kva}` | `save_site` | `place_hold`, `request_booking`, wizard, site pages |
| `bookings.snapshot` | `{site: {name, hours, limits}, drone: <drones row>, operator: <name>}` | `place_hold` | Booking lists and detail |

`branding.logo` and `branding.hero` may be base64 `data:` images stored inline in the row (about 150 kB and 400 kB limits before encoding overhead).

**Enforced or display only?**

| Rule | Enforced by |
|---|---|
| `limits.max_mtow_kg`, `categories`, `altitude_cap_m` | Database (`request_booking`) |
| `hours` | Database (`request_booking`) |
| `rules.max_quantity` | Database (`place_hold`) |
| `rules.approval`, `rules.lead_time_h` | Database, as an extra `item` approval |
| `limits.flight_modes`, `limits.night`, `rules.max_kva` | Display only |

## 4. Views

Both run with `security_invoker = false`, so they bypass the caller's RLS. Both are readable by `anon` and `authenticated`.

| View | Contents | Used by |
|---|---|---|
| `live_sites` | Live sites of approved owners: `id, slug, name, state, description, limits, hours, website_live, branding, updated_at, owner_name, centre, kinds, pad_count, address` | Public site list, site pages, airspace map, booking pages |
| `busy_claims` | Unreleased claims without booking details | Nothing in the app |

## 5. Database functions

"Definer" functions bypass RLS and check the caller themselves. "Invoker" functions run under RLS.

| Function | Security | Does | Writes | Called from |
|---|---|---|---|---|
| `app_role()`, `app_org()` | definer | Caller's role and organisation | | RLS policies and functions |
| `request_booking(...)` | definer | Checks drone, time, limits, hours, flight area; creates the booking and holds resources | `bookings`, `claims`, `approvals` | `app/app/book/actions.ts` |
| `place_hold(booking, claims, hours)` | definer | All-or-nothing reservation; sets total, snapshot, expiry; creates approvals | `claims`, `approvals`, `bookings` | `request_booking` |
| `decide_approval(approval, status, note)` | definer | Records a decision. Rejection releases all claims. Last approval confirms and marks paid | `approvals`, `claims`, `bookings` | `app/owner/bookings/actions.ts`, `app/app/bookings/actions.ts` |
| `pay_booking(booking)` | definer | Mock payment for an `approved` booking | `bookings`, `claims` | `payBooking` (no UI uses it) |
| `cancel_booking(booking)` | definer | Releases claims, marks cancelled | `claims`, `bookings` | `app/app/bookings/actions.ts` |
| `release_expired_holds()` | definer | Expires pending or approved bookings past their hold | `bookings`, `claims` | `lib/booking-detail.ts`, owner bookings page |
| `site_airspaces(site)` | invoker | Airspaces intersecting the flying area | | Booking page, booking and site detail, availability |
| `site_availability(site, start, end, altitude)` | definer | Busy pads and airspace, stock left | | `app/app/book/actions.ts` |
| `site_problems(site)` | invoker | List of things to fix before going live | | `save_site`, `set_site_live` |
| `save_site(site, details, boundary, area, items)` | invoker | Saves a site and syncs its items; drops an invalid live site to draft | `sites`, `site_items` | `app/owner/actions.ts` |
| `set_site_live(site, live, website)` | invoker | Goes live or offline; needs an approved organisation | `sites` | `app/owner/actions.ts` |
| `admin_review_org(org, status, note)` | definer | Approves or rejects an owner; rejection takes sites offline | `orgs`, `sites` | `app/admin/actions.ts` |
| `admin_users()` | definer | People with login email, administrator only | | `lib/admin-data.ts` |
| `portal_register(...)` | definer, server only | Creates organisation and user | `orgs`, auth, `profiles` | `app/auth/actions.ts` through `pg` |
| `portal_create_user(...)` | definer, server only | Creates auth user, identity and profile | auth, `profiles` | `portal_register`, `scripts/seed.mjs` |

## 6. Access rules

RLS is enabled on all nine tables.

| Table | Read | Direct write |
|---|---|---|
| `orgs` | Own organisation; admin | Update own |
| `profiles` | Own row; admin | Update own (role cannot change) |
| `drones` | Own organisation; admin | Own organisation, operators |
| `sites` | Live sites for everyone; own; admin | Own, owners |
| `site_items` | Wherever the site is readable | Own site, owners |
| `airspaces` | Everyone | None |
| `bookings` | Own (operator); on own sites (owner); admin | Insert own, operators |
| `claims` | With a readable booking; own site's blocks; admin | Owner blocks on own site |
| `approvals` | With a readable booking | None |

### How the app connects

| Client | File | Acts as | Used for |
|---|---|---|---|
| Server client | `src/lib/supabase/server.ts` | Signed-in user | Dashboards and server actions |
| Public client | `src/lib/supabase/public.ts` | Anonymous | Cached public reads |
| Inline anonymous client | `src/app/api/airspace/route.ts` | Anonymous | Airspace GeoJSON |
| Proxy client | `src/lib/supabase/proxy.ts` | Signed-in user | Session refresh and role redirect |
| `pg` pool | `src/lib/db.ts` | Database owner (`DATABASE_URL`) | Registration only |

## 7. Lifecycles

### Booking

```mermaid
stateDiagram-v2
    [*] --> draft : request_booking inserts
    draft --> [*] : hold fails, row deleted
    draft --> pending_approval : place_hold
    pending_approval --> confirmed : last approval (also marked paid)
    pending_approval --> rejected : any refusal
    pending_approval --> expired : hold time passed
    pending_approval --> cancelled : cancel_booking
    confirmed --> cancelled : cancel_booking
```

`approved` and `completed` are allowed by the schema, but the current code never sets them.

- **Claims:** `held` to `confirmed` on approval; to `released` on rejection, expiry or cancellation.
- **Approvals:** `place_hold` always creates one `owner` approval, plus an `item` approval if a chosen item requires it. `request_booking` adds an `item` approval when notice is shorter than `lead_time_h`. Airspace approvals are switched off.

### Site

```mermaid
stateDiagram-v2
    [*] --> draft : createSite
    draft --> live : set_site_live (approved owner, no problems)
    live --> draft : taken offline, save leaves problems, or owner rejected
```

`website_live` is set by `set_site_live` or `saveWebsite`, and cleared whenever the site returns to draft.

### Organisation

Operators are `approved` at registration. Owners go `pending`, then `approved` or `rejected` through `admin_review_org`.

## 8. Usage in the application

Paths are under `src/`. "RPC" means a database function call.

### Accounts and session

| Feature | Code | Data |
|---|---|---|
| Register | `app/auth/actions.ts` `register` | `portal_register` (creates `orgs`, auth user, `profiles`) |
| Log in, log out | `app/auth/actions.ts` | Supabase Auth |
| Current user | `lib/auth.ts` `getCurrentUser` | `profiles` joined to `orgs` |
| Route guard | `proxy.ts` | Token `app_metadata.role` |
| Profile view and save | `components/dashboard/ProfilePage.tsx`, `app/profile-actions.ts` | Read and update `profiles`, `orgs` |
| Menu badges | `lib/pending.ts`, `app/api/pending/route.ts` | Count of pending `approvals` (owner) or pending owner `orgs` (admin) |

### Public pages

| Feature | Code | Data |
|---|---|---|
| Home and site list | `lib/site-summaries.ts` | `live_sites`, `site_items` (cached, tag `sites`) |
| Site page or hosted website | `lib/site-detail.ts` `loadSiteDetail` | `live_sites`, `sites`, `site_items`, `site_airspaces` (cached) |
| Airspace map | `app/(public)/airspace/page.tsx`, `app/api/airspace/route.ts` | `live_sites`, `airspaces` |

### Operator (`/app`)

| Feature | Code | Data |
|---|---|---|
| Dashboard | `app/app/dashboard/page.tsx` | Counts of `bookings` and `drones`; last 5 bookings |
| Drones | `app/app/drones/page.tsx`, `app/app/actions.ts` | Select, insert, delete `drones` |
| Find sites | `app/app/sites/` | Site summaries, own `drones` for the fit check |
| Booking wizard | `app/app/book/page.tsx` | `live_sites`, `sites`, `site_items`, `drones`, `site_airspaces` |
| Availability and request | `app/app/book/actions.ts` | RPC `site_availability`, `request_booking` |
| Booking list and detail | `app/app/bookings/`, `lib/booking-detail.ts` | `bookings`, `claims`, `approvals`, `sites`, `site_items`, `orgs` |
| Cancel | `app/app/bookings/actions.ts` | RPC `cancel_booking` |

### Site owner (`/owner`)

| Feature | Code | Data |
|---|---|---|
| Dashboard and site list | `app/owner/dashboard/`, `app/owner/sites/page.tsx` | `sites` with `site_items` count; pending `approvals` |
| Create site | `app/owner/actions.ts` `createSite` | Insert `sites`, then RPC `save_site` |
| Edit site | `app/owner/sites/[id]/page.tsx`, `saveSite` | `sites`, `site_items`, RPC `save_site` |
| Go live or offline | `setSiteLive` | RPC `set_site_live` |
| Website settings | `app/owner/sites/[id]/website/page.tsx`, `saveWebsite` | Update `sites.branding`, `website_live` |
| Requests and bookings | `app/owner/bookings/` | RPC `release_expired_holds`; `approvals`, `bookings`; RPC `decide_approval` |

### Administrator (`/admin`)

| Feature | Code | Data |
|---|---|---|
| Overview | `app/admin/dashboard/page.tsx` | `loadOrgs`; counts of `sites`, `bookings` |
| Organisations | `app/admin/organisations/`, `lib/admin-data.ts` | `orgs`, RPC `admin_users`, `sites`, `bookings` |
| Review an owner | `app/admin/actions.ts` | RPC `admin_review_org` |
| Sites | `app/admin/sites/`, `loadSiteDetailById` | `sites`, `orgs`, `site_items`, `bookings` |
| Bookings | `app/admin/bookings/` | `bookings`, booking detail |

### Cache invalidation

Public site data is cached under the `sites` tag (revalidates after 120 seconds). `saveSite`, `setSiteLive`, `saveWebsite` and `reviewOrg` call `updateTag("sites")`. `updateProfile` does not, so a renamed owner shows the old name until revalidation.

## 9. Usage matrix

C = create, R = read, U = update, D = delete, including changes made through database functions.

| Table | Public | Operator | Owner | Admin | Seed |
|---|---|---|---|---|---|
| `orgs` | C (registration) | R U | R U | R U | C |
| `profiles` | C (registration) | R U | R U | R | C |
| `drones` | | C R D | | (allowed, unused) | C |
| `sites` | R (live) | R | C R U | R U | C |
| `site_items` | R (live) | R | C R U D | R | C |
| `airspaces` | R | R | R | R | C |
| `bookings` | | C R U | R U | R | |
| `claims` | | C R U | R U | R | |
| `approvals` | | C R | R U | R | |

The seed truncates all nine tables before loading.
