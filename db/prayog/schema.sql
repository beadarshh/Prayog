-- Prayog database, built from docs/data-model-prayog.md. Everything lives in its own schema ("prayog" unless the loader
-- is given another name), so the older tables in "public" are not touched. Load it with scripts/prayog-load.mjs.
-- The public API keys cannot reach these tables: row-level security is on with no policies. The app uses the functions
-- in api.sql.

create extension if not exists citext with schema extensions;
create extension if not exists postgis with schema extensions;    -- map shapes
create extension if not exists btree_gist with schema extensions; -- stops two bookings taking one item at the same time
create extension if not exists pgcrypto with schema extensions;   -- password hashes

create schema prayog;
set local search_path = prayog, public, extensions;

-- ------------------------------------------------------------ accounts and organisations
create table organisations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('applicant', 'site_authority')),
  name text not null,
  pan text not null unique check (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  gstin text check (gstin is null or length(gstin) = 15),
  registered_address text,
  authorised_person text not null,
  contact_email citext not null,
  contact_phone text not null,
  website text,
  logo_path text,
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid references organisations,
  name text not null,
  designation text,
  email citext not null unique,
  mobile text check (mobile is null or mobile ~ '^[0-9]{10}$'),
  role text not null check (role in ('applicant', 'site_authority', 'approver', 'admin', 'super_admin')),
  active boolean not null default true,
  email_verified_at timestamptz,
  mobile_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table organisations add foreign key (reviewed_by) references users;

create table one_time_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users on delete cascade,
  channel text not null check (channel in ('email', 'mobile')),
  destination text not null,
  purpose text not null check (purpose in ('registration', 'super_admin_login', 'password_reset')),
  code_hash text not null,
  attempts int not null default 0 check (attempts <= 5),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table organisation_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations on delete cascade,
  title text not null,
  file_path text not null,
  file_type text not null,
  size_bytes int not null,
  uploaded_by uuid not null references users,
  uploaded_at timestamptz not null default now()
);

create table organisation_change_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations on delete cascade,
  field text not null check (field in ('name', 'pan', 'gstin')),
  old_value text,
  new_value text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'superseded')),
  requested_by uuid not null references users,
  requested_at timestamptz not null default now(),
  decided_by uuid references users,
  decided_at timestamptz,
  decision_note text
);
create unique index on organisation_change_requests (org_id, field) where status = 'pending';

create table systems (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations on delete cascade,
  name text not null,
  category text not null check (category in ('aeroplane', 'rotorcraft', 'hybrid')),
  sub_category text check (sub_category in ('rpas', 'autonomous')),
  takeoff_weight_kg numeric not null check (takeoff_weight_kg > 0),
  drone_class text generated always as (
    case when takeoff_weight_kg <= 0.25 then 'nano' when takeoff_weight_kg <= 2 then 'micro'
         when takeoff_weight_kg <= 25 then 'small' when takeoff_weight_kg <= 150 then 'medium' else 'large' end) stored,
  range_km numeric,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ test sites
create table sites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  site_type text not null check (site_type in ('FTC', 'CTL', 'ENL', 'PTL', 'EWR', 'CUR', 'WFR')),
  number int not null,
  slug text not null unique,
  name text not null,
  location text not null,
  state text not null,
  address text,
  pincode text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  status text not null default 'draft' check (status in ('draft', 'published', 'suspended', 'closed')),
  status_note text,
  published_at timestamptz,
  authority_org_id uuid references organisations,
  contact_person text,
  contact_phone text,
  contact_email citext,
  control_room_phone text,
  operating_days int[],
  opens_at time,
  closes_at time,
  max_altitude_m int check (max_altitude_m > 0),
  max_takeoff_weight_kg numeric check (max_takeoff_weight_kg > 0),
  allowed_classes text[],
  flight_modes text[],
  night_flying boolean not null default false,
  runway_length_m int,
  runway_surface text,
  elevation_m int,
  network_coverage text,
  airspace_zone text check (airspace_zone in ('green', 'yellow', 'red')),
  notam_requirement text,
  boundary geometry(Polygon, 4326),
  operating_area geometry(Polygon, 4326),
  airport_name text,
  airport_distance_km numeric,
  hospital_name text,
  hospital_phone text,
  hospital_distance_km numeric,
  fire_station_name text,
  fire_station_phone text,
  fire_station_distance_km numeric,
  collaborator_name text,
  collaborator_logo_path text,
  collaborator_logo_approved boolean not null default false,
  logo_approved_by uuid references users,
  logo_approved_at timestamptz,
  rates_approved boolean not null default false,
  is_sample boolean not null default false,
  created_by uuid not null references users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_type, number),
  check (opens_at is null or closes_at is null or closes_at > opens_at)
);

create table site_counters (
  site_type text primary key check (site_type in ('FTC', 'CTL', 'ENL', 'PTL', 'EWR', 'CUR', 'WFR')),
  last_number int not null
);

create table site_users (
  site_id uuid references sites on delete cascade,
  user_id uuid references users on delete cascade,
  assigned_by uuid not null references users,
  assigned_at timestamptz not null default now(),
  primary key (site_id, user_id)
);

create table site_media (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites on delete cascade,
  kind text not null check (kind in ('photo', 'site_map')),
  file_path text not null,
  caption text,
  position int not null,
  uploaded_by uuid not null references users,
  created_at timestamptz not null default now()
);

create table site_blocks (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text,
  created_by uuid not null references users,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);

create table site_change_proposals (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites on delete cascade,
  description text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  proposed_by uuid not null references users,
  proposed_at timestamptz not null default now(),
  decided_by uuid references users,
  decided_at timestamptz,
  decision_note text
);

create table site_websites (
  site_id uuid primary key references sites on delete cascade,
  live boolean not null default false,
  tagline text,
  about text,
  colour text,
  logo_path text,
  banner_path text,
  contact_email citext,
  contact_phone text,
  website_url text,
  updated_by uuid references users,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ items
create table items (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites on delete cascade,
  letter text not null check (letter in ('P', 'A', 'E', 'S')),
  number int not null,
  name text not null,
  description text,
  unit text not null check (unit in ('Day', 'Room per night', 'Person per day', 'Vehicle per day')),
  rate numeric(12, 2) not null check (rate >= 0),
  provided_by text not null check (provided_by in ('Internal', 'Third Party')),
  quantity int not null default 1 check (quantity >= 1),
  pad_type text check (pad_type in ('Pad', 'Runway')),
  length_m int,
  altitude_limit_m int,
  flight_mode text check (flight_mode in ('VLOS', 'BVLOS')),
  airspace_zone text check (airspace_zone in ('green', 'yellow', 'red')),
  notam_required boolean not null default false,
  supply text not null default 'site_provides' check (supply in ('site_provides', 'applicant_brings')),
  max_kva numeric,
  notice_hours int,
  geometry geometry(Geometry, 4326),
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, letter, number),
  check (quantity = 1 or letter = 'S'),
  check (letter <> 'P' or pad_type is not null),
  check (letter <> 'A' or (altitude_limit_m is not null and flight_mode is not null))
);

create table item_counters (
  site_id uuid references sites on delete cascade,
  letter text check (letter in ('P', 'A', 'E', 'S')),
  last_number int not null,
  primary key (site_id, letter)
);

create table item_providers (
  item_id uuid primary key references items on delete cascade,
  provider_name text not null,
  contact_person text,
  phone text,
  email citext
);

create table item_conflicts (
  item_a uuid references items on delete cascade,
  item_b uuid references items on delete cascade,
  created_by uuid not null references users,
  created_at timestamptz not null default now(),
  primary key (item_a, item_b),
  check (item_a < item_b)
);

-- ------------------------------------------------------------ approval flows
create table flow_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table flow_template_steps (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references flow_templates on delete cascade,
  position int not null check (position between 1 and 8),
  name text not null,
  approver_title text not null,
  assignee_type text not null check (assignee_type in ('site_authority', 'users')),
  condition text not null check (condition in ('always', 'notam')),
  target_days int check (target_days > 0),
  needs_document boolean not null default false
);

create table site_flow_steps (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites on delete cascade,
  position int not null check (position between 1 and 8),
  name text not null,
  approver_title text not null,
  assignee_type text not null check (assignee_type in ('site_authority', 'users')),
  condition text not null check (condition in ('always', 'notam')),
  target_days int check (target_days > 0),
  needs_document boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index on site_flow_steps (site_id, position) where active;

create table site_flow_step_approvers (
  step_id uuid references site_flow_steps on delete cascade,
  user_id uuid references users on delete cascade,
  primary key (step_id, user_id)
);

-- ------------------------------------------------------------ safety documents
create table safety_documents (
  id uuid primary key default gen_random_uuid(),
  doc_type text not null check (doc_type in ('guideline', 'site_sop', 'site_safety_instructions')),
  tab text not null check (tab in ('Before the Test', 'During the Test', 'Emergency', 'Laboratories and Special Ranges', 'Site SOPs')),
  title text not null,
  site_id uuid references sites on delete cascade,
  position int not null,
  created_at timestamptz not null default now(),
  check ((doc_type = 'guideline') = (site_id is null))
);
create unique index on safety_documents (site_id, doc_type) where site_id is not null;

create table safety_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references safety_documents on delete cascade,
  version text not null,
  issued_on date not null,
  issuing_authority text not null,
  file_path text not null,
  status text not null check (status in ('uploaded', 'approved')),
  approved_by uuid references users,
  approved_at timestamptz,
  uploaded_by uuid not null references users,
  uploaded_at timestamptz not null default now(),
  unique (document_id, version)
);

-- ------------------------------------------------------------ bookings
create sequence booking_serial_seq;

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique,
  org_id uuid not null references organisations,
  requested_by uuid not null references users,
  site_id uuid not null references sites,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  purpose text,
  max_altitude_m int,
  flight_mode text check (flight_mode in ('VLOS', 'BVLOS')),
  flight_area geometry(Polygon, 4326),
  status text not null check (status in ('pending', 'confirmed', 'completed', 'declined', 'cancelled')),
  total_amount numeric(12, 2) not null,
  internal_items_free boolean not null,
  org_name text not null,
  org_pan text not null,
  org_gstin text,
  org_address text,
  site_code text not null,
  site_name text not null,
  safety_acknowledged_at timestamptz not null,
  safety_acknowledged_by uuid not null references users,
  sop_version_id uuid references safety_document_versions,
  submitted_at timestamptz not null default now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  closed_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (status not in ('declined', 'cancelled') or closed_reason is not null)
);

create table booking_systems (
  booking_id uuid references bookings on delete cascade,
  system_id uuid references systems,
  name text not null,
  takeoff_weight_kg numeric not null,
  drone_class text not null,
  primary key (booking_id, system_id)
);

create table booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  item_id uuid not null references items,
  item_code text not null,
  item_name text not null,
  unit text not null,
  quantity int not null check (quantity > 0),
  units int not null check (units > 0),
  rate numeric(12, 2) not null,
  provided_by text not null,
  amount numeric(12, 2) not null,
  unique (booking_id, item_id)
);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  site_id uuid not null references sites,
  item_id uuid not null references items,
  exclusive boolean not null,
  period tstzrange not null,
  quantity int not null default 1,
  status text not null check (status in ('held', 'confirmed', 'released')),
  created_at timestamptz not null default now(),
  released_at timestamptz,
  constraint reservations_no_overlap exclude using gist (item_id with =, period with &&) where (exclusive and status <> 'released')
);

create table booking_steps (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  position int not null,
  name text not null,
  approver_title text not null,
  assignee_type text not null check (assignee_type in ('site_authority', 'users')),
  target_days int,
  needs_document boolean not null,
  status text not null check (status in ('waiting', 'open', 'approved', 'declined')),
  opened_at timestamptz,
  due_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references users,
  unique (booking_id, position)
);
create unique index on booking_steps (booking_id) where status = 'open';

create table booking_step_approvers (
  booking_step_id uuid references booking_steps on delete cascade,
  user_id uuid references users on delete cascade,
  primary key (booking_step_id, user_id)
);

create table booking_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings on delete cascade,
  booking_step_id uuid references booking_steps,
  event text not null check (event in ('submitted', 'approved', 'declined', 'reassigned', 'paid', 'completed', 'cancelled')),
  user_id uuid not null references users,
  role text not null,
  occurred_at timestamptz not null default now(),
  remarks text,
  external_reference text,
  decision_date date,
  document_path text,
  check (event not in ('declined', 'cancelled') or remarks is not null)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings on delete cascade,
  amount numeric(12, 2) not null,
  method text check (method in ('bank_transfer', 'cheque', 'online', 'other')),
  reference text,
  paid_at timestamptz not null,
  recorded_by uuid not null references users,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  booking_id uuid not null references bookings on delete cascade,
  booking_step_id uuid references booking_steps on delete cascade,
  kind text not null check (kind in ('step_open', 'approved', 'declined', 'overdue', 'cancelled')),
  channel text not null check (channel in ('email', 'portal')),
  title text not null,
  body text not null,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, booking_id, booking_step_id, kind, channel)
);

-- ------------------------------------------------------------ portal, log and map
create table facility_cards (
  site_type text primary key,
  title text not null,
  card_text text not null,
  hidden boolean not null default false,
  position int not null,
  updated_by uuid references users,
  updated_at timestamptz not null default now()
);

create table settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references users,
  updated_at timestamptz not null default now()
);

create table activity_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  actor_name text not null,
  action text not null,
  entity text not null,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  occurred_at timestamptz not null default now()
);

create table airspaces (
  id uuid primary key default gen_random_uuid(),
  source_id text unique,
  name text not null,
  zone text not null check (zone in ('green', 'yellow', 'red')),
  floor_m int not null,
  ceiling_m int not null,
  geometry geometry(Polygon, 4326) not null,
  created_at timestamptz not null default now()
);

create function append_only() returns trigger language plpgsql as
$$ begin raise exception 'This record cannot be changed or deleted.'; end $$;
create trigger booking_history_append_only before update or delete on booking_history for each row execute function append_only();
create trigger activity_log_append_only before update or delete on activity_log for each row execute function append_only();

create index on sites (status, site_type, state);
create index on bookings (site_id, status);
create index on bookings (org_id, submitted_at desc);
create index on reservations (site_id, item_id);
create index on booking_steps (status, due_at);
create index on booking_step_approvers (user_id);
create index on booking_history (booking_id, occurred_at);
create index on notifications (user_id, read_at);
create index on activity_log (occurred_at desc);
create index on airspaces using gist (geometry);

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'prayog' loop
    execute format('alter table prayog.%I enable row level security', t);
  end loop;
end $$;
revoke all on schema prayog from anon, authenticated;
