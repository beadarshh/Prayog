-- Undoes 002_booking_contact_copy.sql. First reinstall the functions from the version of ../api.sql before it,
-- because the newer ones use these columns.
alter table prayog.bookings
  drop column org_authorised_person, drop column org_contact_email, drop column org_contact_phone, drop column org_website;
