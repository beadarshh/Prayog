# Prayog: data model and brief audit

Checks [data-model-prayog.md](data-model-prayog.md) against `db/prayog/schema.sql`, the live `prayog` schema, the screens in
`src/demo` and the developer brief ("Prayog Final Developer Prompt"). Section numbers (§) are the brief's. Screen findings
come from reading the code; the screens were not exercised.

## Model, schema file and database

They match: 34 tables, with the same columns, constraints and indexes. The live functions match `db/prayog/api.sql`.

Cosmetic only: the model does not mark seven key columns as Req, and writes `int[]` for `integer[]`.

## Removed

Neither the brief nor the app uses these, and all were empty or at their default. Migration:
`db/prayog/migrations/001_drop_unused.sql`, undone by `001_drop_unused.down.sql`.

| Table | Removed |
|---|---|
| `site_websites` | The whole table |
| `organisations` | `status`, `review_note`, `reviewed_by`, `reviewed_at` |
| `systems` | `sub_category`, `range_km`, `retired_at` |
| `sites` | `pincode`, `status_note`, `night_flying`, `allowed_classes` |
| `items` | `description`, `length_m`, `supply`, `max_kva`, `notice_hours` |
| `item_providers` | `email` |
| `site_media` | `caption` |
| `site_blocks` | `reason` |
| `site_change_proposals`, `organisation_change_requests` | `decision_note` |

## Kept because the brief asks for them, but the app does not use them yet

| In the model | Brief | Missing from the app |
|---|---|---|
| `one_time_codes`, `users.mobile_verified_at` | §11.1 one-time code at every Super Admin login; registration with PAN and one-time code | No one-time code step |
| `sites.boundary`, `operating_area`, `items.geometry` | §11.2 part 5: site boundary, flying areas and corridors on the map | No drawing |
| `bookings.flight_area` | "Keep existing behaviour: map selection" | No selection, so model rule 9 is not checked |
| `sites.hospital_phone`, `fire_station_phone` | §8 Emergency Contacts (phone numbers are implied, not named) | No input |

## Other gaps against the brief

| Gap | Brief | Verdict |
|---|---|---|
| Notifications are stored but no screen shows them; no email | §10.2 notify the approver and the Applicant | Required |
| No reminder when a step passes its target time (the screen does show "Overdue") | §10.1 send a reminder | Required |
| Approval reference number, decision date and document are saved but never shown | §10.1 records the decision with these | Recording is met; showing them is advisable |
| A step takes only one named approver | §10.1 "one or more named users" | Required |
| An item's name, unit, provider or conflicts cannot be edited, only its rate (or it is retired) | §11.2 add or edit a site | Required |
| A site photograph cannot be removed | §11.2 part 8 | Advisable |
| Public pages are not cached, and every page loads all the data without paging | §12 | Required |
| Server functions run in US East (`iad1`), the database in Mumbai | §12 same region | Required |
| Deployed `/` and `/sites` took 1.5 to 2.7 s to respond from the development machine | §12 main content within 1.5 s on 4G | Likely not met; not measured on 4G |
| No automated tests | Acceptance checks | Required |
| `docs/data-model.md`, which describes the deleted older tables, still says "Parikshan" | §1 search must return nothing | Required |
| Some Super Admin tables show a site code without its location | §3 | Advisable |
| Keyboard use, dark mode, the map without WebGL, and signed-in screens at 360 px | Acceptance checks | Not verified |
| Provider contact is one box, saved as `contact_person` | §6 provider name and contact | Met |
| Payment has no method or reference inputs | §10.2 "Payment is recorded" | Not required |

The last table is not a full acceptance check of the brief.

## Booking contact details (fixed)

§9 requires a booking to keep the organisation details as submitted. Authorised person, contact email, phone and website are
now copied onto the booking (`db/prayog/migrations/002_booking_contact_copy.sql`).

## Also fixed

Password change in My Profile (§9), a Pad or Runway filter on Test Sites (§4), separate distance inputs for nearby services
(§11.2), the README (§1) and the airspace zone on sites and A items (§4, §5, §11.2).

## The three defects (fixed)

All three are fixed: templates fill in the first active approver, Add User asks for the organisation, and the Super Admin can add a
Site Authority organisation on the Organisations page.

| Defect | Brief | Verdict |
|---|---|---|
| Choosing the Airfield, Laboratory, or Firing or EW Range template in the flow editor and saving fails: the approver is the placeholder `u-approver`, which is not a valid id | §10.1 templates are selected and then edited; acceptance: add a site with an approval flow without a code change | Must fix |
| Add User has no organisation field, so a new Applicant cannot apply and a new Site Authority user has no Organisation Profile | §11.1 Applicant and Site Authority act for their organisation; §9 Organisation Profile | Must fix |
| No screen creates a Site Authority organisation | §11.2 part 3 organisation and named users; publishing needs a Site Authority | Must fix for a new Site Authority |

## Checked by running it

- 31 acceptance rules passed against the live functions, rolled back afterwards: minimum one item, totals of 7,500 and 16,000,
  unavailable and conflicting items, approval steps and who may decide them, role permissions, draft and provider
  privacy, organisation change approval and the append-only log. Two applications at the same instant were not tested.
- Type check, lint and build pass. There are no automated tests.
- Public pages at 360 px: no sideways scrolling, both header marks visible, no base64 images.
- Deployed HTML is 37 to 80 KB per page, under the 150 KB target.
