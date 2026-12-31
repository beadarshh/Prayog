-- A booking keeps the organisation's contact details as they were when it was submitted (brief, section 9).
-- Existing bookings are filled from the current profile. Run before reinstalling the functions from ../api.sql.
alter table prayog.bookings
  add column org_authorised_person text,
  add column org_contact_email extensions.citext,
  add column org_contact_phone text,
  add column org_website text;
update prayog.bookings b set org_authorised_person = o.authorised_person, org_contact_email = o.contact_email,
  org_contact_phone = o.contact_phone, org_website = o.website
from prayog.organisations o where o.id = b.org_id;
alter table prayog.bookings
  alter column org_authorised_person set not null,
  alter column org_contact_email set not null,
  alter column org_contact_phone set not null;
