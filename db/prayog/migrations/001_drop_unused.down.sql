-- Puts back what 001_drop_unused.sql removed.
alter table prayog.organisations
  add column status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  add column review_note text,
  add column reviewed_by uuid references prayog.users,
  add column reviewed_at timestamptz;
alter table prayog.systems
  add column sub_category text check (sub_category in ('rpas', 'autonomous')),
  add column range_km numeric,
  add column retired_at timestamptz;
alter table prayog.sites
  add column pincode text,
  add column status_note text,
  add column night_flying boolean not null default false,
  add column allowed_classes text[];
alter table prayog.items
  add column description text,
  add column length_m int,
  add column supply text not null default 'site_provides' check (supply in ('site_provides', 'applicant_brings')),
  add column max_kva numeric,
  add column notice_hours int;
alter table prayog.item_providers add column email extensions.citext;
alter table prayog.site_media add column caption text;
alter table prayog.site_blocks add column reason text;
alter table prayog.site_change_proposals add column decision_note text;
alter table prayog.organisation_change_requests add column decision_note text;
create table prayog.site_websites (
  site_id uuid primary key references prayog.sites on delete cascade,
  live boolean not null default false,
  tagline text,
  about text,
  colour text,
  logo_path text,
  banner_path text,
  contact_email extensions.citext,
  contact_phone text,
  website_url text,
  updated_by uuid references prayog.users,
  updated_at timestamptz not null default now()
);
alter table prayog.site_websites enable row level security;
