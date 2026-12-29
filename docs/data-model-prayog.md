# Prayog: data model

A fresh database design for Prayog, built from the developer brief and the demo. Every table lists every column.
**It is a design. Nothing has been created in any database.**

**Stack:** Postgres with PostGIS, `btree_gist` and `pgcrypto`; an authentication service that stores passwords;
row-level security; private and public file storage.

**Conventions:** `id` is `uuid` with default `gen_random_uuid()`. Times are `timestamptz`, shown in India time. Money is
`numeric(12,2)` in rupees, excluding taxes. **Req** means the column cannot be empty. A `*_path` column holds a storage
path, never a file or base64 text. Names in `code style` in the Rule column are allowed values.

## Contents

1. [Overview](#1-overview)
2. [Accounts and organisations](#2-accounts-and-organisations)
3. [Test Sites](#3-test-sites)
4. [Items](#4-items)
5. [Approval flows](#5-approval-flows)
6. [Bookings](#6-bookings)
7. [Safety documents](#7-safety-documents)
8. [Portal, log and map](#8-portal-log-and-map)
9. [Rules](#9-rules)
10. [Operations](#10-operations)
11. [Access](#11-access)
12. [Starting data](#12-starting-data)
13. [Brief coverage](#13-brief-coverage)
14. [Decisions needed](#14-decisions-needed)

## 1. Overview

```mermaid
erDiagram
    organisations |o--o{ users : employs
    organisations ||--o{ organisation_documents : has
    organisations ||--o{ organisation_change_requests : requests
    organisations ||--o{ systems : owns
    organisations |o--o{ sites : "is authority of"
    users ||--o{ one_time_codes : receives

    sites ||--o{ site_users : assigns
    users ||--o{ site_users : "works at"
    sites ||--o{ site_media : shows
    sites ||--o{ site_blocks : blocks
    sites ||--o{ site_change_proposals : receives
    sites ||--o| site_websites : publishes
    sites ||--o{ items : has
    sites ||--o{ item_counters : numbers
    items ||--o| item_providers : "provided by"
    items ||--o{ item_conflicts : conflicts
    sites ||--o{ site_flow_steps : "approval flow"
    site_flow_steps ||--o{ site_flow_step_approvers : names
    flow_templates ||--o{ flow_template_steps : has

    organisations ||--o{ bookings : makes
    sites ||--o{ bookings : receives
    bookings ||--o{ booking_systems : uses
    bookings ||--|{ booking_items : contains
    bookings ||--o{ reservations : holds
    bookings ||--|{ booking_steps : needs
    booking_steps ||--o{ booking_step_approvers : names
    bookings ||--|{ booking_history : records
    bookings ||--o| payments : "paid by"
    users ||--o{ notifications : gets

    sites |o--o{ safety_documents : "has SOP"
    safety_documents ||--o{ safety_document_versions : versions
```

36 tables. `site_counters`, `facility_cards`, `settings`, `activity_log` and `airspaces` stand alone.

## 2. Accounts and organisations

### `users`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key, same as the authentication account |
| `org_id` | uuid | `organisations`. Empty for DFI staff and outside approvers |
| `name` | text | Req |
| `designation` | text | |
| `email` | citext | Req, unique |
| `mobile` | text | 10 digits |
| `role` | text | Req. `applicant`, `site_authority`, `approver`, `admin`, `super_admin` |
| `active` | boolean | Req, default true |
| `email_verified_at` | timestamptz | |
| `mobile_verified_at` | timestamptz | |
| `last_login_at` | timestamptz | |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `one_time_codes`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `user_id` | uuid | `users`. Empty before registration is complete |
| `channel` | text | Req. `email`, `mobile` |
| `destination` | text | Req |
| `purpose` | text | Req. `registration`, `super_admin_login`, `password_reset` |
| `code_hash` | text | Req. The code itself is never stored |
| `attempts` | int | Req, default 0, at most 5 |
| `expires_at` | timestamptz | Req |
| `used_at` | timestamptz | |
| `created_at` | timestamptz | Req |

### `organisations`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `kind` | text | Req. `applicant`, `site_authority` |
| `name` | text | Req. Change needs approval |
| `pan` | text | Req, unique, format `AAAAA9999A`. Change needs approval |
| `gstin` | text | 15 characters. Change needs approval |
| `registered_address` | text | |
| `authorised_person` | text | Req |
| `contact_email` | citext | Req |
| `contact_phone` | text | Req |
| `website` | text | |
| `logo_path` | text | |
| `status` | text | Req. `pending`, `approved`, `rejected` |
| `review_note` | text | |
| `reviewed_by` | uuid | `users` |
| `reviewed_at` | timestamptz | |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `organisation_documents`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `org_id` | uuid | Req |
| `title` | text | Req |
| `file_path` | text | Req |
| `file_type` | text | Req |
| `size_bytes` | int | Req |
| `uploaded_by` | uuid | Req |
| `uploaded_at` | timestamptz | Req |

### `organisation_change_requests`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `org_id` | uuid | Req |
| `field` | text | Req. `name`, `pan`, `gstin` |
| `old_value` | text | Stays in use until approval |
| `new_value` | text | Req |
| `status` | text | Req. `pending`, `approved`, `declined`, `superseded`. One `pending` per organisation and field |
| `requested_by` | uuid | Req |
| `requested_at` | timestamptz | Req |
| `decided_by` | uuid | |
| `decided_at` | timestamptz | |
| `decision_note` | text | |

### `systems`

The Applicant's drones and other systems.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `org_id` | uuid | Req |
| `name` | text | Req |
| `category` | text | Req. `aeroplane`, `rotorcraft`, `hybrid` |
| `sub_category` | text | `rpas`, `autonomous` |
| `takeoff_weight_kg` | numeric | Req, above 0 |
| `drone_class` | text | Generated from weight: `nano` to 0.25 kg, `micro` to 2, `small` to 25, `medium` to 150, else `large` |
| `range_km` | numeric | |
| `retired_at` | timestamptz | |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

## 3. Test Sites

### `sites`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `code` | text | Req, unique, for example `FTC-01`. Set by the system |
| `site_type` | text | Req. `FTC`, `CTL`, `ENL`, `PTL`, `EWR`, `CUR`, `WFR` |
| `number` | int | Req, unique within the type |
| `slug` | text | Req, unique, for example `ftc-01` |
| `name` | text | Req, title case |
| `location` | text | Req |
| `state` | text | Req |
| `address` | text | |
| `pincode` | text | |
| `latitude` | numeric(9,6) | |
| `longitude` | numeric(9,6) | |
| `status` | text | Req. `draft`, `published`, `suspended`, `closed` |
| `status_note` | text | Notice shown while suspended |
| `published_at` | timestamptz | |
| `authority_org_id` | uuid | `organisations`. Empty shows "To be updated" |
| `contact_person` | text | |
| `contact_phone` | text | |
| `contact_email` | citext | |
| `control_room_phone` | text | |
| `operating_days` | int[] | 0 Sunday to 6 Saturday |
| `opens_at` | time | |
| `closes_at` | time | After `opens_at` |
| `max_altitude_m` | int | **Maximum flying height** above ground. Empty for laboratories |
| `max_takeoff_weight_kg` | numeric | Empty for laboratories |
| `allowed_classes` | text[] | Drone classes accepted |
| `flight_modes` | text[] | `VLOS`, `BVLOS` |
| `night_flying` | boolean | Req, default false |
| `runway_length_m` | int | |
| `runway_surface` | text | |
| `elevation_m` | int | |
| `network_coverage` | text | |
| `airspace_zone` | text | `green`, `yellow`, `red` |
| `notam_requirement` | text | |
| `boundary` | geometry(Polygon) | For the map |
| `operating_area` | geometry(Polygon) | Flying area, inside `boundary` |
| `airport_name` | text | |
| `airport_distance_km` | numeric | |
| `hospital_name` | text | |
| `hospital_phone` | text | |
| `hospital_distance_km` | numeric | |
| `fire_station_name` | text | |
| `fire_station_phone` | text | |
| `fire_station_distance_km` | numeric | |
| `collaborator_name` | text | |
| `collaborator_logo_path` | text | |
| `collaborator_logo_approved` | boolean | Req, default false |
| `logo_approved_by` | uuid | Super Admin |
| `logo_approved_at` | timestamptz | |
| `rates_approved` | boolean | Req, default false. False shows "Sample rates" |
| `is_sample` | boolean | Req, default false |
| `created_by` | uuid | Req |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `site_counters`

| Column | Type | Rule |
|---|---|---|
| `site_type` | text | Primary key |
| `last_number` | int | Req. Only goes up |

### `site_users`

| Column | Type | Rule |
|---|---|---|
| `site_id` | uuid | Primary key with `user_id` |
| `user_id` | uuid | A `site_authority` user |
| `assigned_by` | uuid | Req |
| `assigned_at` | timestamptz | Req |

### `site_media`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `site_id` | uuid | Req |
| `kind` | text | Req. `photo`, `site_map` |
| `file_path` | text | Req |
| `caption` | text | |
| `position` | int | Req |
| `uploaded_by` | uuid | Req |
| `created_at` | timestamptz | Req |

### `site_blocks`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `site_id` | uuid | Req |
| `from_date` | date | Req |
| `to_date` | date | Req, not before `from_date` |
| `reason` | text | |
| `created_by` | uuid | Req |
| `created_at` | timestamptz | Req |

### `site_change_proposals`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `site_id` | uuid | Req |
| `description` | text | Req |
| `status` | text | Req. `pending`, `accepted`, `declined` |
| `proposed_by` | uuid | Req |
| `proposed_at` | timestamptz | Req |
| `decided_by` | uuid | |
| `decided_at` | timestamptz | |
| `decision_note` | text | |

### `site_websites`

The page a Site Authority can publish for its own site.

| Column | Type | Rule |
|---|---|---|
| `site_id` | uuid | Primary key |
| `live` | boolean | Req, default false |
| `tagline` | text | |
| `about` | text | |
| `colour` | text | |
| `logo_path` | text | |
| `banner_path` | text | |
| `contact_email` | citext | |
| `contact_phone` | text | |
| `website_url` | text | |
| `updated_by` | uuid | |
| `updated_at` | timestamptz | Req |

## 4. Items

### `items`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `site_id` | uuid | Req |
| `letter` | text | Req. `P` pads and runways, `A` airspace, `E` equipment, `S` services |
| `number` | int | Req, unique within site and letter. Never reused |
| `name` | text | Req |
| `description` | text | |
| `unit` | text | Req. `Day`, `Room per night`, `Person per day`, `Vehicle per day` |
| `rate` | numeric(12,2) | Req, 0 or more. Stored even when free |
| `provided_by` | text | Req. `Internal`, `Third Party` |
| `quantity` | int | Req, default 1. Above 1 only for `S` |
| `pad_type` | text | `Pad`, `Runway`. Req for `P` |
| `length_m` | int | Runway or corridor length |
| `altitude_limit_m` | int | Req for `A`. Not above the site's `max_altitude_m` |
| `flight_mode` | text | `VLOS`, `BVLOS`. Req for `A` |
| `airspace_zone` | text | For `A` |
| `notam_required` | boolean | Req, default false |
| `supply` | text | Req. `site_provides`, `applicant_brings` |
| `max_kva` | numeric | Limit for a generator the Applicant brings |
| `notice_hours` | int | Notice needed before the slot |
| `geometry` | geometry | Point or polygon on the map |
| `retired_at` | timestamptz | Set instead of deleting |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `item_counters`

| Column | Type | Rule |
|---|---|---|
| `site_id` | uuid | Primary key with `letter` |
| `letter` | text | `P`, `A`, `E`, `S` |
| `last_number` | int | Req. Only goes up |

### `item_providers`

Never returned to Applicants.

| Column | Type | Rule |
|---|---|---|
| `item_id` | uuid | Primary key |
| `provider_name` | text | Req |
| `contact_person` | text | |
| `phone` | text | |
| `email` | citext | |

### `item_conflicts`

| Column | Type | Rule |
|---|---|---|
| `item_a` | uuid | Primary key with `item_b`; `item_a < item_b` |
| `item_b` | uuid | Same site as `item_a` |
| `created_by` | uuid | Req |
| `created_at` | timestamptz | Req |

## 5. Approval flows

### `flow_templates`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `name` | text | Req, unique |
| `created_at` | timestamptz | Req |

### `flow_template_steps`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `template_id` | uuid | Req |
| `position` | int | Req, 1 to 8 |
| `name` | text | Req |
| `approver_title` | text | Req |
| `assignee_type` | text | Req. `site_authority`, `users` |
| `condition` | text | Req. `always`, `notam` |
| `target_days` | int | |
| `needs_document` | boolean | Req, default false |

### `site_flow_steps`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `site_id` | uuid | Req |
| `position` | int | Req, 1 to 8, unique among active steps |
| `name` | text | Req |
| `approver_title` | text | Req. Shown as "Pending with ..." |
| `assignee_type` | text | Req. `site_authority`, `users` |
| `condition` | text | Req. `always`, `notam` |
| `target_days` | int | |
| `needs_document` | boolean | Req, default false |
| `active` | boolean | Req, default true |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `site_flow_step_approvers`

| Column | Type | Rule |
|---|---|---|
| `step_id` | uuid | Primary key with `user_id` |
| `user_id` | uuid | An `approver` or `site_authority` user |

## 6. Bookings

Reference numbers come from the sequence `booking_serial_seq`.

### `bookings`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `reference_no` | text | Req, unique, for example `FTC01-2612-0045` |
| `org_id` | uuid | Req |
| `requested_by` | uuid | Req |
| `site_id` | uuid | Req |
| `starts_at` | timestamptz | Req |
| `ends_at` | timestamptz | Req, after `starts_at` |
| `purpose` | text | |
| `max_altitude_m` | int | **Flying height applied for.** Req for flight sites |
| `flight_mode` | text | `VLOS`, `BVLOS` |
| `flight_area` | geometry(Polygon) | Selected on the map, inside the flying area |
| `status` | text | Req. `pending`, `confirmed`, `completed`, `declined`, `cancelled` |
| `total_amount` | numeric(12,2) | Req, calculated on the server |
| `internal_items_free` | boolean | Req, the setting at submission |
| `org_name` | text | Req, copy at submission |
| `org_pan` | text | Req, copy |
| `org_gstin` | text | Copy |
| `org_address` | text | Copy |
| `site_code` | text | Req, copy |
| `site_name` | text | Req, copy |
| `safety_acknowledged_at` | timestamptz | Req |
| `safety_acknowledged_by` | uuid | Req |
| `sop_version_id` | uuid | `safety_document_versions`. Empty when no SOP exists |
| `submitted_at` | timestamptz | Req |
| `confirmed_at` | timestamptz | |
| `completed_at` | timestamptz | |
| `closed_reason` | text | Req when `declined` or `cancelled` |
| `created_at` | timestamptz | Req |
| `updated_at` | timestamptz | Req |

### `booking_systems`

| Column | Type | Rule |
|---|---|---|
| `booking_id` | uuid | Primary key with `system_id` |
| `system_id` | uuid | `systems` |
| `name` | text | Req, copy |
| `takeoff_weight_kg` | numeric | Req, copy |
| `drone_class` | text | Req, copy |

### `booking_items`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `booking_id` | uuid | Req |
| `item_id` | uuid | Req |
| `item_code` | text | Req, for example `FTC-01/E1` |
| `item_name` | text | Req, copy |
| `unit` | text | Req, copy |
| `quantity` | int | Req, above 0 |
| `units` | int | Req. Days, or nights for `Room per night` |
| `rate` | numeric(12,2) | Req, copy |
| `provided_by` | text | Req, copy |
| `amount` | numeric(12,2) | Req. 0 if Internal and free, else `rate * quantity * units` |

### `reservations`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `booking_id` | uuid | Req |
| `site_id` | uuid | Req |
| `item_id` | uuid | Req |
| `exclusive` | boolean | Req. True for `P`, `A`, `E` |
| `period` | tstzrange | Req |
| `quantity` | int | Req, default 1 |
| `status` | text | Req. `held`, `confirmed`, `released` |
| `created_at` | timestamptz | Req |
| `released_at` | timestamptz | |

```sql
alter table reservations add constraint reservations_no_overlap
  exclude using gist (item_id with =, period with &&)
  where (exclusive and status <> 'released');
```

### `booking_steps`

Copied from the site's flow at submission.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `booking_id` | uuid | Req |
| `position` | int | Req, unique per booking |
| `name` | text | Req |
| `approver_title` | text | Req |
| `assignee_type` | text | Req. `site_authority`, `users` |
| `target_days` | int | |
| `needs_document` | boolean | Req |
| `status` | text | Req. `waiting`, `open`, `approved`, `declined`. One `open` per booking |
| `opened_at` | timestamptz | |
| `due_at` | timestamptz | `opened_at` plus `target_days`. Past it shows "Overdue" |
| `decided_at` | timestamptz | |
| `decided_by` | uuid | |

### `booking_step_approvers`

| Column | Type | Rule |
|---|---|---|
| `booking_step_id` | uuid | Primary key with `user_id` |
| `user_id` | uuid | |

### `booking_history`

Append only. The status tracker is drawn from it.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `booking_id` | uuid | Req |
| `booking_step_id` | uuid | Empty for events that are not a step |
| `event` | text | Req. `submitted`, `approved`, `declined`, `reassigned`, `paid`, `completed`, `cancelled` |
| `user_id` | uuid | Req |
| `role` | text | Req, as displayed at the time |
| `occurred_at` | timestamptz | Req |
| `remarks` | text | Req for `declined` and `cancelled` |
| `external_reference` | text | Outside agency's reference number |
| `decision_date` | date | Outside agency's date |
| `document_path` | text | Req when the step needs a document |

### `payments`

No row, and no Payment step, when the total is 0.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `booking_id` | uuid | Req, unique |
| `amount` | numeric(12,2) | Req |
| `method` | text | `bank_transfer`, `cheque`, `online`, `other` |
| `reference` | text | |
| `paid_at` | timestamptz | Req |
| `recorded_by` | uuid | Req |
| `created_at` | timestamptz | Req |

### `notifications`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `user_id` | uuid | Req |
| `booking_id` | uuid | Req |
| `booking_step_id` | uuid | |
| `kind` | text | Req. `step_open`, `approved`, `declined`, `overdue`, `cancelled` |
| `channel` | text | Req. `email`, `portal` |
| `title` | text | Req |
| `body` | text | Req |
| `sent_at` | timestamptz | |
| `read_at` | timestamptz | |
| `created_at` | timestamptz | Req |

Unique on `(user_id, booking_id, booking_step_id, kind, channel)`, so nothing is sent twice.

## 7. Safety documents

### `safety_documents`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `doc_type` | text | Req. `guideline`, `site_sop`, `site_safety_instructions` |
| `tab` | text | Req. `Before the Test`, `During the Test`, `Emergency`, `Laboratories and Special Ranges`, `Site SOPs` |
| `title` | text | Req |
| `site_id` | uuid | Req for the two site types; empty for `guideline` |
| `position` | int | Req |
| `created_at` | timestamptz | Req |

### `safety_document_versions`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `document_id` | uuid | Req |
| `version` | text | Req, unique per document |
| `issued_on` | date | Req |
| `issuing_authority` | text | Req |
| `file_path` | text | Req |
| `status` | text | Req. `uploaded`, `approved` |
| `approved_by` | uuid | |
| `approved_at` | timestamptz | |
| `uploaded_by` | uuid | Req |
| `uploaded_at` | timestamptz | Req |

The latest approved version is shown. Earlier versions are kept. With none, the entry shows "To be issued".

## 8. Portal, log and map

### `facility_cards`

| Column | Type | Rule |
|---|---|---|
| `site_type` | text | Primary key |
| `title` | text | Req |
| `card_text` | text | Req |
| `hidden` | boolean | Req, default false |
| `position` | int | Req |
| `updated_by` | uuid | |
| `updated_at` | timestamptz | Req |

### `settings`

| Column | Type | Rule |
|---|---|---|
| `key` | text | Primary key. `internal_items_free`, `notice_text` |
| `value` | jsonb | Req |
| `updated_by` | uuid | |
| `updated_at` | timestamptz | Req |

### `activity_log`

Append only.

| Column | Type | Rule |
|---|---|---|
| `id` | bigint identity | Primary key |
| `actor_id` | uuid | Req |
| `actor_name` | text | Req |
| `action` | text | Req |
| `entity` | text | Req. Table name |
| `entity_id` | text | |
| `old_value` | jsonb | |
| `new_value` | jsonb | |
| `occurred_at` | timestamptz | Req |

### `airspaces`

Map zones.

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key |
| `source_id` | text | Unique |
| `name` | text | Req |
| `zone` | text | Req. `green`, `yellow`, `red` |
| `floor_m` | int | Req |
| `ceiling_m` | int | Req |
| `geometry` | geometry(Polygon) | Req |
| `created_at` | timestamptz | Req |

## 9. Rules

The server holds all of these, not only the screens.

| # | Rule |
|---|---|
| 1 | An application has one site and at least one item |
| 2 | All items are reserved together, or none |
| 3 | Two applications never get the same item and slot |
| 4 | Conflicting items block each other, both ways |
| 5 | `S` items never exceed `quantity` in any slot |
| 6 | No booking falls on a blocked date or outside operating days and hours |
| 7 | **Flying height** is not above the site's `max_altitude_m`, nor the `altitude_limit_m` of any selected `A` item |
| 8 | **Every system** is within `max_takeoff_weight_kg` and `allowed_classes` |
| 9 | `flight_mode` is one the site allows; `flight_area` is inside `operating_area` |
| 10 | A slot under one day is charged as one day. Nights are days minus 1, at least 1 |
| 11 | A rate, flow or organisation change never alters an existing booking |
| 12 | Only the approver of the open step decides. No step is skipped or approved automatically |
| 13 | Items stay reserved during approval, and are released on decline or cancellation |
| 14 | A booking is `confirmed` only when every step and any payment is complete |
| 15 | Site codes and item numbers are never reused. Items are retired, not deleted |
| 16 | Laboratories (`CTL`, `ENL`, `PTL`) have `E` and `S` items only |
| 17 | Publishing needs basic details, Site Authority, items and at least one `always` step |
| 18 | Suspending or closing a site never cancels bookings automatically |
| 19 | The last active Super Admin cannot be removed or downgraded |
| 20 | `booking_history` and `activity_log` cannot be edited or deleted |

## 10. Operations

| Operation | Who | Does |
|---|---|---|
| `register_organisation` | Public | Checks PAN and one-time code; creates organisation and user |
| `submit_application` | Applicant | Locks the site, checks rules 1 to 10, reserves, copies the flow, opens step 1 |
| `decide_step` | Approver of the open step | Approves and opens the next, or declines and releases |
| `reassign_step` | Super Admin | Changes the approver and records it |
| `record_payment` | Site Authority, Admin, Super Admin | Records payment and confirms |
| `complete_booking` | Site Authority | Marks the test completed |
| `cancel_booking` | Applicant, Super Admin | Releases reservations |
| `add_site`, `duplicate_site` | Super Admin | Takes the next code; duplicate copies items and flow only |
| `save_site`, `save_flow`, `import_items` | Super Admin | Saves a part; CSV rows are all checked before any is saved |
| `set_site_status` | Super Admin | Publishes, suspends or closes |
| `request_org_change`, `decide_org_change` | Organisation user; Admin, Super Admin | Change with approval |
| `flag_overdue_steps` | Scheduled job | One reminder per overdue step |

`submit_application` starts with `pg_advisory_xact_lock` on the site, so applications for one site are handled one
at a time. Any failure undoes everything.

## 11. Access

R read, W write.

| Data | Public | Applicant | Site Authority | Approver | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Published sites, items, flow steps | R | R | R | R | R | R W |
| Draft sites | | | Own R | | R | R W |
| Provider details | | | Own R | | R | R W |
| Blocked dates, availability | R | R | Own W | R | R | R |
| Change proposals, site web page | | | Own W | | R | R W |
| Bookings and history | | Own | Own sites | Assigned | R | R |
| Approval decisions | | | Own step | Own step | | If assigned |
| Payments | | Own R | Own W | | W | W |
| Organisation profile | | Own W | Own W | | R, approve changes | R, approve changes |
| Users and roles | | Own profile | Own profile | Own profile | Own profile | W |
| Safety documents | R | R | Own site W | R | R | W |
| Settings, templates, cards | | | | | R | W |
| Activity log | | | | | R | R |

## 12. Starting data

All figures are samples until DFI confirms them.

### Sites

| Code | Name | Location | Flow | Max height | Max weight |
|---|---|---|---|---|---|
| FTC-01 | Karnataka Testing Site | Chikkaballapura, Karnataka | Standard | 120 m | 25 kg |
| FTC-02 | Coastal Corridor Test Site | Gujarat | Standard | 120 m | 25 kg |
| FTC-03 | Himalayan Foothills Test Range | Uttarakhand | Standard | 120 m | 25 kg |
| FTC-04 | Thar Desert Test Range | Rajasthan | Airfield | 120 m | 25 kg |
| FTC-05 | CISF Noida Unit | Uttar Pradesh | Standard | To be updated | To be updated |
| CTL-01 | Sample Component Laboratory | Karnataka | Laboratory | Not applicable | Not applicable |

### Items of FTC-01

| Code | Item | Unit | Provided by | Rate (₹) | Quantity |
|---|---|---|---|---|---|
| P1 | Launch pad 1 | Day | Internal | 1,000 | 1 |
| P2 | Launch pad 2 | Day | Internal | 1,000 | 1 |
| P3 | Runway | Day | Internal | 3,500 | 1 |
| A1 | Flying area | Day | Internal | 1,000 | 1 |
| A2 | Corridor, 50 km | Day | Internal | 5,000 | 1 |
| E1 | Genset, 10 kVA | Day | Third Party | 3,500 | 1 |
| E2 | Battery charging station | Day | Internal | 500 | 1 |
| E3 | RTK base station | Day | Internal | 1,500 | 1 |
| E4 | Telemetry recorder | Day | Internal | 2,000 | 1 |
| E5 | Weather station | Day | Internal | 500 | 1 |
| E6 | Tethered hover stand | Day | Internal | 1,500 | 1 |
| E7 | Tracking radar | Day | Third Party | 25,000 | 1 |
| S1 | Lodging | Room per night | Third Party | 2,000 | 6 |
| S2 | Meals | Person per day | Third Party | 600 | 40 |
| S3 | Local transport | Vehicle per day | Third Party | 3,000 | 3 |
| S4 | Ambulance | Day | Third Party | 5,000 | 1 |
| S5 | Fire tender | Day | Third Party | 8,000 | 1 |
| S6 | Safety pilot | Day | Internal | 3,000 | 2 |

FTC-02 to FTC-05 start with P1, P3, A1, A2, E1, E2, S1 and S2. CTL-01 has E1 Thrust bench (₹1,500), E2 Battery
cycler (₹1,000) and S1 Lodging (₹2,000, quantity 4). These three rates were made up for the demo.

### Flow templates

| Template | Steps |
|---|---|
| Standard | Site Approval |
| Airfield | Site Approval, Air Defence Clearance, Flight Approval and NOTAM |
| Laboratory | Technical Review, Slot Approval |
| Firing or EW Range | Site Approval, Range Safety Clearance |

### Other

- `settings`: `internal_items_free` true, `notice_text` empty.
- `facility_cards`: seven, one for each site type.
- `safety_documents`: titles from section 8 of the brief, with no versions. No safety content is written.
- First Super Admin: created by a setup command from an environment variable. No password is in the repository.
- Demo users and sample bookings are not loaded.

## 13. Brief coverage

| Brief section | Where it is held |
|---|---|
| 1 Name, 7 Text | Application text, no tables |
| 2 Branding and logos | `sites.collaborator_*`, `logo_approved_*` |
| 3 Site nomenclature, facility types | `sites`, `site_counters`, `facility_cards` |
| 4 Item nomenclature | `items`, `item_counters`, `item_conflicts` |
| 5 Site pages | `sites`, `site_media`, `items`, `site_blocks`, `safety_documents` |
| 6 Booking and rates | `bookings`, `booking_items`, `reservations`, `item_providers`, `settings`, `payments` |
| 8 Safety and SOPs | `safety_documents`, `safety_document_versions`, `bookings.safety_*` |
| 9 Organisation Profile | `organisations`, `organisation_documents`, `organisation_change_requests` |
| 10 Approval flow and tracker | `flow_*`, `site_flow_*`, `booking_steps`, `booking_history`, `notifications` |
| 11 Super Admin | `users`, `activity_log`; dashboard figures are calculated, not stored |
| 12 Speed | `*_path` columns; indexes below |
| 13 Corrections | `systems.drone_class` generated from weight |

Indexes: `sites (status, site_type, state)`, `bookings (site_id, status)`, `bookings (org_id, submitted_at desc)`,
`reservations (site_id, item_id)`, `booking_steps (status, due_at)`, `booking_step_approvers (user_id)`,
`booking_history (booking_id, occurred_at)`, `notifications (user_id, read_at)`, `activity_log (occurred_at desc)`.

## 14. Decisions needed

| Question | Assumed here |
|---|---|
| Maximum height and weight for each site, above all FTC-05 | 120 m and 25 kg as samples; empty for FTC-05 |
| Booking serial across the portal or per site | Across the portal |
| Should a Site Authority still have its own web page | Yes (`site_websites`) |
| Can an Applicant bring own equipment | Yes (`items.supply`) |
| Must a flight application include a P and an A item | No, one item of any kind |
| Payment taken online or recorded by staff | Recorded by staff |
| Steps needing documents, and target times | None |
