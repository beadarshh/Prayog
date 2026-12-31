-- Removes what neither the developer brief nor the app uses. Every column here was empty or at its default.
-- Run after reinstalling the functions from ../api.sql. Undo with 001_drop_unused.down.sql.
drop table prayog.site_websites;
alter table prayog.organisations drop column status, drop column review_note, drop column reviewed_by, drop column reviewed_at;
alter table prayog.systems drop column sub_category, drop column range_km, drop column retired_at;
alter table prayog.sites drop column pincode, drop column status_note, drop column night_flying, drop column allowed_classes;
alter table prayog.items drop column description, drop column length_m, drop column supply, drop column max_kva, drop column notice_hours;
alter table prayog.item_providers drop column email;
alter table prayog.site_media drop column caption;
alter table prayog.site_blocks drop column reason;
alter table prayog.site_change_proposals drop column decision_note;
alter table prayog.organisation_change_requests drop column decision_note;
