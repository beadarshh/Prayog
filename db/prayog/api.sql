-- The whole server side of Prayog, so that the app needs only the Supabase URL and anon key.
-- Three functions are callable through the API:
--   public.prayog_load()            what the caller may see (works signed out)
--   public.prayog_act(name, args)   one change, after checking who is asking
--   public.prayog_may_upload(path)  used by the storage rule in storage.sql
-- Everything else stays in the "prayog" schema, which the public keys cannot reach. Safe to run again.

create or replace function prayog.must(ok boolean, msg text) returns void language plpgsql as
$$ begin if ok is not true then raise exception using message = msg, errcode = 'P0001'; end if; end $$;

create or replace function prayog.today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function prayog.role_name(role text) returns text language sql immutable as
$$ select case role when 'applicant' then 'Applicant' when 'site_authority' then 'Site Authority' when 'approver' then 'Approver' when 'admin' then 'Admin' else 'Super Admin' end $$;

-- The screens call the roles "authority" and "superadmin".
create or replace function prayog.db_role(role text) returns text language sql immutable as
$$ select case role when 'applicant' then 'applicant' when 'authority' then 'site_authority' when 'approver' then 'approver' when 'admin' then 'admin' when 'superadmin' then 'super_admin' end $$;

create or replace function prayog.log(me prayog.users, action text, entity text, entity_id text, old_value text default null, new_value text default null)
returns void language sql set search_path = prayog, extensions, pg_temp as
$$ insert into activity_log (actor_id, actor_name, action, entity, entity_id, old_value, new_value)
   values ((me).id, (me).name, action, entity, entity_id, to_jsonb(old_value), to_jsonb(new_value)) $$;

create or replace function prayog.super_only(me prayog.users) returns void language sql set search_path = prayog, extensions, pg_temp as
$$ select must((me).role = 'super_admin', 'This action is for the Super Admin only.') $$;

create or replace function prayog.site_for(p_code text) returns prayog.sites language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites;
begin
  select * into s from sites where code = p_code for update;
  perform must(s.id is not null, 'This Test Site is not listed.');
  return s;
end $$;

create or replace function prayog.manages(me prayog.users, p_site uuid) returns boolean language sql stable set search_path = prayog, extensions, pg_temp as
$$ select (me).role = 'site_authority' and exists (select 1 from site_users where site_id = p_site and user_id = (me).id) $$;

create or replace function prayog.booking_for(p_ref text) returns prayog.bookings language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare b bookings;
begin
  select * into b from bookings where reference_no = p_ref for update;
  perform must(b.id is not null, 'This booking is not available.');
  return b;
end $$;

create or replace function prayog.approvers_of(b prayog.bookings, s prayog.booking_steps) returns uuid[] language sql stable set search_path = prayog, extensions, pg_temp as
$$ select case when (s).assignee_type = 'site_authority'
     then array(select user_id from site_users where site_id = (b).site_id)
     else array(select user_id from booking_step_approvers where booking_step_id = (s).id) end $$;

create or replace function prayog.notify(users uuid[], p_booking uuid, p_step uuid, kind text, title text, body text) returns void language sql set search_path = prayog, extensions, pg_temp as
$$ insert into notifications (user_id, booking_id, booking_step_id, kind, channel, title, body)
   select u, p_booking, p_step, kind, 'portal', title, body from unnest(users) u on conflict do nothing $$;

create or replace function prayog.history(p_booking uuid, me prayog.users, event text, role text, p_step uuid default null, remarks text default null,
  reference text default null, decision_date date default null, document text default null) returns void language sql set search_path = prayog, extensions, pg_temp as
$$ insert into booking_history (booking_id, user_id, event, role, booking_step_id, remarks, external_reference, decision_date, document_path)
   values (p_booking, (me).id, event, role, p_step, remarks, reference, decision_date, document) $$;

create or replace function prayog.set_status(p_booking uuid, p_status text, reason text default null) returns void language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  update bookings set status = p_status, updated_at = now(), closed_reason = coalesce(reason, closed_reason),
    confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
    completed_at = case when p_status = 'completed' then now() else completed_at end
  where id = p_booking;
  if p_status = 'confirmed' then update reservations set status = 'confirmed' where booking_id = p_booking; end if;
  if p_status in ('declined', 'cancelled') then update reservations set status = 'released', released_at = now() where booking_id = p_booking; end if;
end $$;

create or replace function prayog.cancel(me prayog.users, p_ref text, reason text) returns void language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare b bookings := booking_for(p_ref);
begin
  perform must(me.role = 'super_admin' or (me.role = 'applicant' and b.org_id = me.org_id), 'Only the Applicant or the Super Admin can cancel this booking.');
  perform must(b.status in ('pending', 'confirmed'), 'This booking is closed.');
  perform must(coalesce(reason, '') <> '', 'A reason is required to cancel.');
  update booking_steps set status = 'waiting' where booking_id = b.id and status = 'open';
  perform set_status(b.id, 'cancelled', reason);
  perform history(b.id, me, 'cancelled', role_name(me.role), remarks => reason);
  perform log(me, 'Cancelled ' || p_ref, 'bookings', b.id::text, b.status, 'cancelled');
end $$;

-- "25 kg" or "120 m" or "To be updated" becomes a number or nothing.
create or replace function prayog.amount(value text, label text) returns numeric language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare v text := trim(coalesce(value, ''));
begin
  if v = '' or v = 'To be updated' then return null; end if;
  perform must(v ~* '^\d+(\.\d+)?\s*(kg|m)?$', label || ' must be a number, for example 120.');
  return substring(v from '^\d+(?:\.\d+)?')::numeric;
end $$;

create or replace function prayog.add_item(me prayog.users, s prayog.sites, p_letter text, item jsonb, conflicts jsonb) returns void language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  altitude numeric := amount(item->>'altitude', 'Altitude limit');
  item_name text := trim(coalesce(item->>'name', ''));
  n int; new_id uuid; other text; other_id uuid;
begin
  perform must(p_letter in ('P', 'A', 'E', 'S'), 'The letter must be P, A, E or S.');
  perform must(not (s.site_type in ('CTL', 'ENL', 'PTL') and p_letter in ('P', 'A')), 'Laboratories take E and S items only.');
  perform must(item_name <> '' and (item->>'rate')::numeric >= 0, 'Name and rate are required.');
  if p_letter = 'A' then
    perform must(altitude is not null and coalesce(item->>'los', '') in ('VLOS', 'BVLOS'), 'An airspace item needs an altitude limit and VLOS or BVLOS.');
    perform must(s.max_altitude_m is null or altitude <= s.max_altitude_m, 'The altitude limit cannot be above the site''s ' || s.max_altitude_m || ' m.');
  end if;
  insert into item_counters (site_id, letter, last_number) values (s.id, p_letter, 1)
    on conflict (site_id, letter) do update set last_number = item_counters.last_number + 1 returning last_number into n;
  insert into items (site_id, letter, number, name, unit, rate, provided_by, quantity, pad_type, altitude_limit_m, flight_mode, notam_required, airspace_zone)
  values (s.id, p_letter, n, item_name, item->>'unit', (item->>'rate')::numeric, item->>'providedBy',
    case when p_letter = 'S' then greatest(1, floor(coalesce((item->>'quantity')::numeric, 1))) else 1 end,
    case when p_letter = 'P' then coalesce(item->>'padType', 'Pad') end,
    case when p_letter = 'A' then altitude end, case when p_letter = 'A' then item->>'los' end,
    p_letter = 'A' and coalesce((item->>'notam')::boolean, false), case when p_letter = 'A' then nullif(item->>'zone', '') end)
  returning id into new_id;
  if item->>'providedBy' = 'Third Party' then
    insert into item_providers (item_id, provider_name, contact_person)
    values (new_id, coalesce(nullif(trim(item->>'providerName'), ''), 'To be updated'), nullif(trim(item->>'providerContact'), ''));
  end if;
  for other in select jsonb_array_elements_text(coalesce(conflicts, '[]')) loop
    select id into other_id from items where site_id = s.id and letter || number = other and retired_at is null;
    if other_id is not null then
      insert into item_conflicts (item_a, item_b, created_by) values (least(new_id, other_id), greatest(new_id, other_id), me.id) on conflict do nothing;
    end if;
  end loop;
  perform log(me, 'Added item ' || s.code || '/' || p_letter || n, 'items', new_id::text, null, item_name);
end $$;

create or replace function prayog.item_for(p_code text, p_item text) returns prayog.items language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare i items;
begin
  select it.* into i from items it join sites s on s.id = it.site_id where s.code = p_code and it.letter || it.number = p_item and it.retired_at is null;
  perform must(i.id is not null, 'This item is not listed.');
  return i;
end $$;

create or replace function prayog.new_site(me prayog.users, p_type text, p_name text, p_location text, p_state text) returns prayog.sites language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare n int; new_code text; s sites;
begin
  insert into site_counters (site_type, last_number) values (p_type, 1)
    on conflict (site_type) do update set last_number = site_counters.last_number + 1 returning last_number into n;
  new_code := p_type || '-' || case when n < 10 then '0' else '' end || n;
  insert into sites (code, site_type, number, slug, name, location, state, created_by)
  values (new_code, p_type, n, lower(new_code), p_name, p_location, p_state, me.id) returning * into s;
  insert into item_counters (site_id, letter, last_number) select s.id, l, 0 from unnest(array['P', 'A', 'E', 'S']) l;
  perform log(me, 'Added site', 'sites', s.id::text, null, new_code);
  return s;
end $$;

create or replace function prayog.replace_flow(p_site uuid, steps jsonb) returns void language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare step jsonb; pos bigint; new_id uuid;
begin
  update site_flow_steps set active = false, updated_at = now() where site_id = p_site and active;
  for step, pos in select value, ordinality from jsonb_array_elements(steps) with ordinality loop
    insert into site_flow_steps (site_id, position, name, approver_title, assignee_type, condition, target_days, needs_document)
    values (p_site, pos, trim(step->>'name'), trim(step->>'who'), case when step->>'assignee' = 'authority' then 'site_authority' else 'users' end,
      step->>'condition', (step->>'days')::int, coalesce((step->>'needsDoc')::boolean, false))
    returning id into new_id;
    if jsonb_typeof(step->'assignee') = 'array' then
      insert into site_flow_step_approvers (step_id, user_id) select new_id, u::uuid from jsonb_array_elements_text(step->'assignee') u;
    end if;
  end loop;
end $$;

-- A sign-in account. Only the Super Admin's "Add User" reaches this.
create or replace function prayog.create_account(p_email text, p_password text, p_name text) returns uuid language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare new_id uuid := gen_random_uuid();
begin
  perform must(not exists (select 1 from auth.users where lower(email) = p_email), 'An account with this email already exists.');
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', p_email, crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p_name), now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), new_id, new_id::text, jsonb_build_object('sub', new_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
  return new_id;
end $$;

-- ------------------------------------------------------------ bookings
create or replace function prayog.cmd_submit(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  s sites; i items; org organisations; sys systems; step site_flow_steps; first_step booking_steps; b bookings;
  d_from date; d_to date; t_from text := a->>'start'; t_to text := a->>'end'; day date;
  height int; mode text; flight_site boolean; wanted uuid[];
  starts timestamptz; ends timestamptz; slot tstzrange; free boolean; days int; units int; qty int; taken int; clash text; label text; line_amount numeric; total numeric := 0;
  sop uuid; serial bigint; ref text; new_step uuid; pos int := 0; chosen uuid[];
begin
  perform must(me.role = 'applicant' and me.org_id is not null, 'Only an Applicant can apply.');
  perform must((a->>'agreed')::boolean, 'The safety declaration must be accepted.');
  s := site_for(a->>'code');
  perform must(s.status = 'published', 'This Test Site does not accept applications.');
  -- One application at a time for a site, so two can never take the same item and slot.
  perform pg_advisory_xact_lock(hashtext(s.id::text));

  perform must(a->>'from' ~ '^\d{4}-\d{2}-\d{2}$' and a->>'to' ~ '^\d{4}-\d{2}-\d{2}$' and t_from ~ '^\d{2}:\d{2}$' and t_to ~ '^\d{2}:\d{2}$', 'Enter the slot dates and times.');
  d_from := (a->>'from')::date; d_to := (a->>'to')::date;
  perform must(d_from >= today(), 'The slot cannot start in the past.');
  perform must((a->>'from') || 'T' || t_from < (a->>'to') || 'T' || t_to, 'The end of the slot must be after its start.');
  perform must(not exists (select 1 from site_blocks where site_id = s.id and from_date <= d_to and to_date >= d_from), 'The Test Site is blocked on the selected date.');
  if s.operating_days is not null then
    for day in select g::date from generate_series(d_from, d_to, interval '1 day') g loop
      perform must(extract(dow from day)::int = any (s.operating_days), 'The Test Site does not operate on ' || day || '.');
    end loop;
  end if;
  if s.opens_at is not null then
    perform must(t_from >= to_char(s.opens_at, 'HH24:MI') and t_to <= to_char(s.closes_at, 'HH24:MI'),
      'The Test Site operates from ' || to_char(s.opens_at, 'HH24:MI') || ' to ' || to_char(s.closes_at, 'HH24:MI') || '.');
  end if;

  chosen := array(select id from items where site_id = s.id and retired_at is null and coalesce((a->'picked'->>(letter || number))::numeric, 0) > 0
                  order by array_position(array['P', 'A', 'E', 'S'], letter), number);
  perform must(cardinality(chosen) > 0, 'Select at least one item to continue.');

  flight_site := s.site_type not in ('CTL', 'ENL', 'PTL');
  if flight_site then
    height := floor(coalesce((a->>'height')::numeric, 0));
    mode := coalesce(a->>'mode', '');
    perform must(height > 0, 'Enter the maximum flying height in metres.');
    perform must(s.max_altitude_m is null or height <= s.max_altitude_m, 'The maximum flying height at this Test Site is ' || s.max_altitude_m || ' m.');
    for i in select * from items where id = any (chosen) and letter = 'A' loop
      perform must(height <= i.altitude_limit_m, 'The maximum flying height for ' || i.letter || i.number || ' ' || i.name || ' is ' || i.altitude_limit_m || ' m.');
    end loop;
    perform must(mode in ('VLOS', 'BVLOS'), 'Select VLOS or BVLOS.');
    perform must(s.flight_modes is null or mode = any (s.flight_modes), mode || ' flying is not offered at this Test Site.');
  end if;

  wanted := array(select jsonb_array_elements_text(coalesce(a->'systemIds', '[]'))::uuid);
  perform must((select count(*) from systems where id = any (wanted) and org_id = me.org_id) = cardinality(wanted), 'A selected system is not registered to this organisation.');
  for sys in select * from systems where id = any (wanted) loop
    perform must(s.max_takeoff_weight_kg is null or sys.takeoff_weight_kg <= s.max_takeoff_weight_kg,
      sys.name || ' weighs ' || sys.takeoff_weight_kg || ' kg. The limit at this Test Site is ' || s.max_takeoff_weight_kg || ' kg.');
  end loop;

  perform must(exists (select 1 from site_flow_steps f where f.site_id = s.id and f.active and (f.condition = 'always' or exists (select 1 from items where id = any (chosen) and notam_required))),
    'This Test Site has no approval flow. Applications are not accepted yet.');

  starts := ((a->>'from') || ' ' || t_from)::timestamp at time zone 'Asia/Kolkata';
  ends := ((a->>'to') || ' ' || t_to)::timestamp at time zone 'Asia/Kolkata';
  slot := tstzrange(starts, ends, '[)');
  free := coalesce((select value = 'true'::jsonb from settings where key = 'internal_items_free'), true);
  days := greatest(1, d_to - d_from + 1);

  select * into org from organisations where id = me.org_id;
  select v.id into sop from safety_documents d join safety_document_versions v on v.document_id = d.id
    where d.site_id = s.id and d.doc_type = 'site_sop' and v.status = 'approved' order by v.uploaded_at desc limit 1;
  serial := nextval('booking_serial_seq');
  ref := replace(s.code, '-', '') || '-' || to_char(today(), 'YYMM') || '-' || case when serial < 10000 then lpad(serial::text, 4, '0') else serial::text end;

  insert into bookings (reference_no, org_id, requested_by, site_id, starts_at, ends_at, purpose, max_altitude_m, flight_mode, status, total_amount, internal_items_free,
    org_name, org_pan, org_gstin, org_address, org_authorised_person, org_contact_email, org_contact_phone, org_website,
    site_code, site_name, safety_acknowledged_at, safety_acknowledged_by, sop_version_id)
  values (ref, org.id, me.id, s.id, starts, ends, nullif(trim(a->>'purpose'), ''), height, mode, 'pending', 0, free,
    org.name, org.pan, org.gstin, org.registered_address, org.authorised_person, org.contact_email, org.contact_phone, org.website,
    s.code, s.name, now(), me.id, sop)
  returning * into b;

  insert into booking_systems (booking_id, system_id, name, takeoff_weight_kg, drone_class)
  select b.id, id, name, takeoff_weight_kg, drone_class from systems where id = any (wanted);

  for i in select it.* from unnest(chosen) with ordinality c (id, o) join items it on it.id = c.id order by c.o loop
    qty := case when i.letter = 'S' then least(i.quantity, greatest(1, floor((a->'picked'->>(i.letter || i.number))::numeric))) else 1 end;
    label := s.code || '/' || i.letter || i.number || ' ' || i.name;
    clash := null;
    select o.letter || o.number into clash from item_conflicts c
      join items o on o.id = case when c.item_a = i.id then c.item_b else c.item_a end
      join reservations r on r.item_id = o.id
      where i.id in (c.item_a, c.item_b) and r.booking_id <> b.id and r.status <> 'released' and r.period && slot limit 1;
    perform must(clash is null, label || ' is unavailable: it conflicts with ' || clash || ', which is reserved for this slot.');
    select coalesce(sum(quantity), 0) into taken from reservations r where r.item_id = i.id and r.status <> 'released' and r.period && slot;
    perform must(taken + qty <= case when i.letter = 'S' then i.quantity else 1 end, label || ' is unavailable for this slot.');
    units := case when i.unit = 'Room per night' then greatest(1, days - 1) else days end;
    line_amount := case when i.provided_by = 'Internal' and free then 0 else i.rate * qty * units end;
    total := total + line_amount;
    insert into booking_items (booking_id, item_id, item_code, item_name, unit, quantity, units, rate, provided_by, amount)
    values (b.id, i.id, s.code || '/' || i.letter || i.number, i.name, i.unit, qty, units, i.rate, i.provided_by, line_amount);
    insert into reservations (booking_id, site_id, item_id, exclusive, period, quantity, status) values (b.id, s.id, i.id, i.letter <> 'S', slot, qty, 'held');
  end loop;
  update bookings set total_amount = total where id = b.id;

  for step in select * from site_flow_steps f where f.site_id = s.id and f.active and (f.condition = 'always' or exists (select 1 from items where id = any (chosen) and notam_required)) order by f.position loop
    pos := pos + 1;
    insert into booking_steps (booking_id, position, name, approver_title, assignee_type, target_days, needs_document, status, opened_at, due_at)
    values (b.id, pos, step.name, step.approver_title, step.assignee_type, step.target_days, step.needs_document,
      case when pos = 1 then 'open' else 'waiting' end, case when pos = 1 then now() end, case when pos = 1 then now() + make_interval(days => step.target_days) end)
    returning id into new_step;
    insert into booking_step_approvers (booking_step_id, user_id) select new_step, user_id from site_flow_step_approvers where step_id = step.id;
    if pos = 1 then
      select * into first_step from booking_steps where id = new_step;
      perform notify(approvers_of(b, first_step), b.id, new_step, 'step_open', 'Approval required', ref || ': ' || step.name || ' is pending.');
    end if;
  end loop;
  perform history(b.id, me, 'submitted', 'Applicant');
  perform log(me, 'Submitted application ' || ref, 'bookings', b.id::text);
  return ref;
end $$;

create or replace function prayog.cmd_decide(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  b bookings := booking_for(a->>'ref');
  step booking_steps; nxt booking_steps;
  decision text := a->>'decision';
  reason text := nullif(trim(a->>'reason'), '');
  document text := case when a->>'document' like 'bookings/' || (a->>'ref') || '/%' then a->>'document' end;
begin
  select * into step from booking_steps where id = (a->>'stepId')::uuid and booking_id = b.id and status = 'open';
  perform must(b.status = 'pending' and step.id is not null and me.id = any (approvers_of(b, step)), 'This step is no longer open to this user.');
  perform must(decision in ('approved', 'declined'), 'Approve or decline the step.');
  perform must(decision <> 'declined' or reason is not null, 'A reason is required to decline.');
  perform must(decision <> 'approved' or not step.needs_document or document is not null, 'A document is required for this step.');
  update booking_steps set status = decision, decided_at = now(), decided_by = me.id where id = step.id;
  perform history(b.id, me, decision, step.approver_title, step.id, case when decision = 'declined' then reason end,
    nullif(trim(a->>'reference'), ''), nullif(a->>'decisionDate', '')::date, document);
  if decision = 'declined' then
    perform set_status(b.id, 'declined', reason);
  else
    select * into nxt from booking_steps where booking_id = b.id and status = 'waiting' order by position limit 1;
    if nxt.id is not null then
      update booking_steps set status = 'open', opened_at = now(), due_at = now() + make_interval(days => nxt.target_days) where id = nxt.id;
      perform notify(approvers_of(b, nxt), b.id, nxt.id, 'step_open', 'Approval required', b.reference_no || ': ' || nxt.name || ' is pending.');
    elsif b.total_amount = 0 then
      perform set_status(b.id, 'confirmed');
    end if;
  end if;
  perform notify(array[b.requested_by], b.id, step.id, decision, step.name || ' ' || decision, b.reference_no || ': ' || step.name || ' was ' || decision || '.');
  perform log(me, case when decision = 'approved' then 'Approved ' else 'Declined ' end || step.name || ' of ' || b.reference_no, 'bookings', b.id::text, null, reason);
  return null;
end $$;

create or replace function prayog.cmd_reassign(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare b bookings; step booking_steps; target users;
begin
  perform super_only(me);
  b := booking_for(a->>'ref');
  select * into step from booking_steps where booking_id = b.id and status = 'open';
  perform must(step.id is not null, 'No step is open on this booking.');
  select * into target from users where id = (a->>'userId')::uuid and active and role in ('approver', 'site_authority');
  perform must(target.id is not null, 'Select an active approver.');
  update booking_steps set assignee_type = 'users' where id = step.id;
  delete from booking_step_approvers where booking_step_id = step.id;
  insert into booking_step_approvers (booking_step_id, user_id) values (step.id, target.id);
  perform history(b.id, me, 'reassigned', 'Super Admin', step.id, target.name);
  perform notify(array[target.id], b.id, step.id, 'step_open', 'Approval required', b.reference_no || ': ' || step.name || ' is assigned to you.');
  perform log(me, 'Reassigned approver of ' || b.reference_no, 'bookings', b.id::text, null, target.name);
  return null;
end $$;

create or replace function prayog.cmd_recordpayment(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare b bookings := booking_for(a->>'ref');
begin
  perform must(me.role in ('admin', 'super_admin') or manages(me, b.site_id), 'Payment is recorded by the Site Authority or the Admin.');
  perform must(b.status = 'pending' and b.total_amount > 0 and not exists (select 1 from booking_steps where booking_id = b.id and status <> 'approved'), 'Payment is recorded after all approvals.');
  insert into payments (booking_id, amount, method, paid_at, recorded_by) values (b.id, b.total_amount, 'other', now(), me.id);
  perform history(b.id, me, 'paid', role_name(me.role));
  perform set_status(b.id, 'confirmed');
  perform log(me, 'Recorded payment for ' || b.reference_no, 'payments', b.id::text);
  return null;
end $$;

create or replace function prayog.cmd_complete(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare b bookings := booking_for(a->>'ref');
begin
  perform must(manages(me, b.site_id), 'Only the Site Authority marks a test completed.');
  perform must(b.status = 'confirmed', 'Only a confirmed booking can be completed.');
  perform set_status(b.id, 'completed');
  perform history(b.id, me, 'completed', 'Site Authority');
  perform log(me, 'Marked test completed for ' || b.reference_no, 'bookings', b.id::text);
  return null;
end $$;

create or replace function prayog.cmd_cancel(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  perform cancel(me, a->>'ref', trim(a->>'reason'));
  return null;
end $$;

-- ------------------------------------------------------------ sites and items
create or replace function prayog.cmd_blockdate(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites := site_for(a->>'code'); day date := (a->>'date')::date; remove boolean := coalesce((a->>'remove')::boolean, false);
begin
  perform must(manages(me, s.id) or me.role = 'super_admin', 'Only the Site Authority of this Test Site can block dates.');
  if remove then
    delete from site_blocks where site_id = s.id and from_date = day and to_date = day;
  else
    perform must(day >= today(), 'A past date cannot be blocked.');
    insert into site_blocks (site_id, from_date, to_date, created_by) values (s.id, day, day, me.id);
  end if;
  perform log(me, case when remove then 'Unblocked ' else 'Blocked ' end || day || ' at ' || s.code, 'site_blocks', s.id::text);
  return null;
end $$;

create or replace function prayog.cmd_propose(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites := site_for(a->>'code'); body text := nullif(trim(a->>'text'), '');
begin
  perform must(manages(me, s.id), 'Only the Site Authority of this Test Site can propose changes.');
  perform must(body is not null, 'Describe the change.');
  insert into site_change_proposals (site_id, description, proposed_by) values (s.id, body, me.id);
  perform log(me, 'Proposed change to ' || s.code, 'site_change_proposals', s.id::text, null, body);
  return null;
end $$;

create or replace function prayog.cmd_decideproposal(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  perform super_only(me);
  update site_change_proposals set status = case when a->>'status' = 'Accepted' then 'accepted' else 'declined' end, decided_by = me.id, decided_at = now() where id = (a->>'id')::uuid;
  perform log(me, (a->>'status') || ' site data proposal', 'site_change_proposals', a->>'id');
  return null;
end $$;

create or replace function prayog.cmd_addsite(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites; approver uuid; steps jsonb;
begin
  perform super_only(me);
  perform must(trim(coalesce(a->>'name', '')) <> '' and trim(coalesce(a->>'location', '')) <> '' and trim(coalesce(a->>'state', '')) <> '', 'Site name, location and State are required.');
  s := new_site(me, a->>'type', trim(a->>'name'), trim(a->>'location'), trim(a->>'state'));
  select id into approver from users where role = 'approver' and active order by created_at limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'who', f.approver_title, 'condition', f.condition, 'needsDoc', f.needs_document,
      'assignee', case when f.assignee_type = 'site_authority' or approver is null then to_jsonb('authority'::text) else jsonb_build_array(approver) end) order by f.position), '[]')
    into steps from flow_template_steps f join flow_templates t on t.id = f.template_id where t.name = a->>'template';
  perform replace_flow(s.id, steps);
  return s.slug;
end $$;

create or replace function prayog.cmd_savesite(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  s sites; p jsonb := a->'patch'; x jsonb; v text; days int[]; lat numeric; lng numeric; modes text[]; photo text; pos bigint; folder text;
  day_names constant text[] := array['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
begin
  perform super_only(me);
  s := site_for(a->>'code');
  folder := 'sites/' || s.code || '/%';
  if p ? 'name' then perform must(nullif(trim(p->>'name'), '') is not null, 'Site name is required.'); s.name := trim(p->>'name'); end if;
  if p ? 'location' then perform must(nullif(trim(p->>'location'), '') is not null, 'Location is required.'); s.location := trim(p->>'location'); end if;
  if p ? 'state' then perform must(nullif(trim(p->>'state'), '') is not null, 'State is required.'); s.state := trim(p->>'state'); end if;
  if p ? 'address' then s.address := nullif(trim(p->>'address'), ''); end if;
  if p ? 'coordinates' then
    v := trim(coalesce(p->>'coordinates', ''));
    if v = '' then
      s.latitude := null; s.longitude := null;
    else
      perform must(v ~ '^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$', 'Coordinates must be written as "13.265, 77.79".');
      lat := split_part(v, ',', 1)::numeric; lng := split_part(v, ',', 2)::numeric;
      perform must(abs(lat) <= 90 and abs(lng) <= 180, 'Coordinates must be written as "13.265, 77.79".');
      s.latitude := lat; s.longitude := lng;
    end if;
  end if;
  x := p->'collaborator';
  if jsonb_typeof(x) = 'object' then
    s.collaborator_name := nullif(trim(x->>'name'), '');
    if x->>'logo' like folder then s.collaborator_logo_path := x->>'logo'; end if;
    if coalesce((x->>'logoApproved')::boolean, false) and not s.collaborator_logo_approved then s.logo_approved_by := me.id; s.logo_approved_at := now(); end if;
    s.collaborator_logo_approved := coalesce((x->>'logoApproved')::boolean, false);
  end if;
  if p ? 'authorityOrgId' then s.authority_org_id := nullif(p->>'authorityOrgId', '')::uuid; end if;
  if jsonb_typeof(p->'authorityUsers') = 'array' then
    delete from site_users where site_id = s.id;
    insert into site_users (site_id, user_id, assigned_by) select s.id, u::uuid, me.id from jsonb_array_elements_text(p->'authorityUsers') u;
  end if;
  x := p->'contacts';
  if jsonb_typeof(x) = 'object' then
    s.contact_person := nullif(trim(x->>'person'), ''); s.contact_phone := nullif(trim(x->>'phone'), '');
    s.contact_email := nullif(trim(x->>'email'), ''); s.control_room_phone := nullif(trim(x->>'controlRoom'), '');
  end if;
  x := p->'specs';
  if jsonb_typeof(x) = 'object' then
    v := trim(coalesce(x->>'hours', ''));
    if v = '' then
      s.opens_at := null; s.closes_at := null;
    else
      perform must(v ~ '^([01]\d|2[0-3]):[0-5]\d to ([01]\d|2[0-3]):[0-5]\d$' and left(v, 5) < right(v, 5), 'Operating hours must be written as "06:00 to 18:00".');
      s.opens_at := left(v, 5)::time; s.closes_at := right(v, 5)::time;
    end if;
    v := lower(trim(coalesce(x->>'days', '')));
    if v = '' then days := null;
    elsif v = 'all days' then days := array[0, 1, 2, 3, 4, 5, 6];
    elsif v = 'monday to friday' then days := array[1, 2, 3, 4, 5];
    else
      days := array(select array_position(day_names, trim(d)) - 1 from unnest(string_to_array(v, ',')) d);
      perform must(array_position(days, null) is null, 'Operating days must be "All days", "Monday to Friday" or a list such as "Monday, Wednesday".');
    end if;
    s.operating_days := days;
    s.max_takeoff_weight_kg := amount(x->>'weight', 'Weight limit'); s.max_altitude_m := amount(x->>'altitude', 'Altitude limit');
    s.runway_length_m := amount(x->>'runwayLength', 'Runway length'); s.elevation_m := amount(x->>'elevation', 'Elevation');
    s.runway_surface := nullif(trim(x->>'runwaySurface'), ''); s.network_coverage := nullif(trim(x->>'network'), '');
  end if;
  x := p->'airspace';
  if jsonb_typeof(x) = 'object' then
    modes := array(select m from regexp_split_to_table(upper(trim(coalesce(x->>'los', ''))), '[,/ ]+|\mAND\M|\mOR\M') m where m <> '');
    perform must(modes <@ array['VLOS', 'BVLOS'], 'Write "VLOS", "BVLOS" or "VLOS, BVLOS".');
    s.flight_modes := nullif(modes, '{}'); s.notam_requirement := nullif(trim(x->>'notam'), '');
    if x ? 'zone' then s.airspace_zone := nullif(x->>'zone', ''); end if;
  end if;
  x := p->'nearby';
  if jsonb_typeof(x) = 'object' then
    s.airport_name := nullif(trim(x->>'airport'), ''); s.hospital_name := nullif(trim(x->>'hospital'), ''); s.fire_station_name := nullif(trim(x->>'fire'), '');
    if x ? 'airportKm' then s.airport_distance_km := amount(x->>'airportKm', 'Airport distance'); end if;
    if x ? 'hospitalKm' then s.hospital_distance_km := amount(x->>'hospitalKm', 'Hospital distance'); end if;
    if x ? 'fireKm' then s.fire_station_distance_km := amount(x->>'fireKm', 'Fire station distance'); end if;
  end if;
  s.updated_at := now();
  update sites set (name, location, state, address, latitude, longitude, collaborator_name, collaborator_logo_path, collaborator_logo_approved, logo_approved_by, logo_approved_at,
      authority_org_id, contact_person, contact_phone, contact_email, control_room_phone, opens_at, closes_at, operating_days, max_takeoff_weight_kg, max_altitude_m,
      runway_length_m, elevation_m, runway_surface, network_coverage, flight_modes, notam_requirement, airport_name, hospital_name, fire_station_name,
      airport_distance_km, hospital_distance_km, fire_station_distance_km, airspace_zone, updated_at)
    = (s.name, s.location, s.state, s.address, s.latitude, s.longitude, s.collaborator_name, s.collaborator_logo_path, s.collaborator_logo_approved, s.logo_approved_by, s.logo_approved_at,
      s.authority_org_id, s.contact_person, s.contact_phone, s.contact_email, s.control_room_phone, s.opens_at, s.closes_at, s.operating_days, s.max_takeoff_weight_kg, s.max_altitude_m,
      s.runway_length_m, s.elevation_m, s.runway_surface, s.network_coverage, s.flight_modes, s.notam_requirement, s.airport_name, s.hospital_name, s.fire_station_name,
      s.airport_distance_km, s.hospital_distance_km, s.fire_station_distance_km, s.airspace_zone, s.updated_at)
    where id = s.id;
  if jsonb_typeof(p->'photos') = 'array' then
    for photo, pos in select value, ordinality from jsonb_array_elements_text(p->'photos') with ordinality loop
      if photo like folder then insert into site_media (site_id, kind, file_path, position, uploaded_by) values (s.id, 'photo', photo, pos, me.id); end if;
    end loop;
  end if;
  if p->>'siteMap' like folder then insert into site_media (site_id, kind, file_path, position, uploaded_by) values (s.id, 'site_map', p->>'siteMap', 0, me.id); end if;
  perform log(me, 'Saved ' || (select string_agg(k, ', ') from jsonb_object_keys(p) k) || ' of ' || s.code, 'sites', s.id::text);
  return null;
end $$;

create or replace function prayog.cmd_setsitestatus(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites; next_status text := lower(a->>'status'); missing text; ref text;
begin
  perform super_only(me);
  s := site_for(a->>'code');
  if next_status = 'published' then
    missing := concat_ws(', ',
      case when s.authority_org_id is null or not exists (select 1 from site_users where site_id = s.id) then 'Site Authority' end,
      case when not exists (select 1 from items where site_id = s.id and retired_at is null) then 'items' end,
      case when not exists (select 1 from site_flow_steps where site_id = s.id and active and condition = 'always') then 'approval flow' end);
    perform must(missing = '', s.code || ' cannot be published. Missing: ' || missing || '.');
  end if;
  update sites set status = next_status, published_at = case when next_status = 'published' then now() else published_at end, updated_at = now() where id = s.id;
  for ref in select jsonb_array_elements_text(coalesce(a->'cancel', '[]')) loop
    perform cancel(me, ref, trim(a->>'reason'));
  end loop;
  perform log(me, 'Status of ' || s.code, 'sites', s.id::text, s.status, next_status);
  return null;
end $$;

create or replace function prayog.cmd_duplicatesite(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare source sites; copy sites; i items; f site_flow_steps; new_id uuid; ids jsonb := '{}';
begin
  perform super_only(me);
  source := site_for(a->>'code');
  copy := new_site(me, source.site_type, 'Copy of ' || source.name, 'To be updated', source.state);
  for i in select * from items where site_id = source.id and retired_at is null loop
    insert into items (site_id, letter, number, name, unit, rate, provided_by, quantity, pad_type, altitude_limit_m, flight_mode, notam_required, airspace_zone)
    values (copy.id, i.letter, i.number, i.name, i.unit, i.rate, i.provided_by, i.quantity, i.pad_type, i.altitude_limit_m, i.flight_mode, i.notam_required, i.airspace_zone)
    returning id into new_id;
    ids := ids || jsonb_build_object(i.id::text, new_id);
    insert into item_providers (item_id, provider_name, contact_person, phone) select new_id, provider_name, contact_person, phone from item_providers where item_id = i.id;
  end loop;
  insert into item_conflicts (item_a, item_b, created_by)
    select least((ids->>(item_a::text))::uuid, (ids->>(item_b::text))::uuid), greatest((ids->>(item_a::text))::uuid, (ids->>(item_b::text))::uuid), me.id
    from item_conflicts where ids ? item_a::text and ids ? item_b::text;
  update item_counters t set last_number = o.last_number from item_counters o where t.site_id = copy.id and o.site_id = source.id and o.letter = t.letter;
  for f in select * from site_flow_steps where site_id = source.id and active order by position loop
    insert into site_flow_steps (site_id, position, name, approver_title, assignee_type, condition, target_days, needs_document)
    values (copy.id, f.position, f.name, f.approver_title, f.assignee_type, f.condition, f.target_days, f.needs_document) returning id into new_id;
    insert into site_flow_step_approvers (step_id, user_id) select new_id, user_id from site_flow_step_approvers where step_id = f.id;
  end loop;
  return null;
end $$;

create or replace function prayog.cmd_additems(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites; x jsonb;
begin
  perform super_only(me);
  s := site_for(a->>'code');
  for x in select jsonb_array_elements(a->'items') loop
    perform add_item(me, s, x->>'letter', x->'item', x->'conflicts');
  end loop;
  return null;
end $$;

create or replace function prayog.cmd_retireitem(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare i items;
begin
  perform super_only(me);
  i := item_for(a->>'code', a->>'id');
  update items set retired_at = now() where id = i.id;
  delete from item_conflicts where i.id in (item_a, item_b);
  perform log(me, 'Retired item ' || (a->>'code') || '/' || (a->>'id'), 'items', i.id::text);
  return null;
end $$;

create or replace function prayog.cmd_setrate(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare i items; rate_value numeric := (a->>'rate')::numeric;
begin
  perform super_only(me);
  perform must(rate_value >= 0, 'The rate must be 0 or more.');
  i := item_for(a->>'code', a->>'id');
  update items set rate = rate_value, updated_at = now() where id = i.id;
  perform log(me, 'Rate of ' || (a->>'code') || '/' || (a->>'id'), 'items', i.id::text, '₹' || trim_scale(i.rate), '₹' || trim_scale(rate_value));
  return null;
end $$;

-- The zone of a flying area or corridor that already exists.
create or replace function prayog.cmd_setzone(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare i items; v_zone text := nullif(a->>'zone', '');
begin
  perform super_only(me);
  i := item_for(a->>'code', a->>'id');
  perform must(i.letter = 'A', 'Only an A item has an airspace zone.');
  update items set airspace_zone = v_zone, updated_at = now() where id = i.id;
  perform log(me, 'Airspace zone of ' || (a->>'code') || '/' || (a->>'id'), 'items', i.id::text, i.airspace_zone, v_zone);
  return null;
end $$;

create or replace function prayog.cmd_approverates(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites; ok boolean := coalesce((a->>'value')::boolean, false);
begin
  perform super_only(me);
  s := site_for(a->>'code');
  update sites set rates_approved = ok where id = s.id;
  perform log(me, 'Rates approved for ' || s.code, 'sites', s.id::text, null, case when ok then 'Yes' else 'No' end);
  return null;
end $$;

create or replace function prayog.cmd_saveflow(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare s sites; steps jsonb := a->'steps'; before text;
begin
  perform super_only(me);
  s := site_for(a->>'code');
  perform must(jsonb_array_length(steps) between 1 and 8, 'A flow has one to eight approval steps.');
  perform must(not exists (select 1 from jsonb_array_elements(steps) x where trim(coalesce(x->>'name', '')) = '' or trim(coalesce(x->>'who', '')) = ''
      or not (x->>'assignee' = 'authority' or (jsonb_typeof(x->'assignee') = 'array' and x->'assignee' <> '[]'))), 'Each step needs a name, an approver title and an approver.');
  perform must(exists (select 1 from jsonb_array_elements(steps) x where x->>'condition' = 'always'), 'At least one step must apply to every application.');
  select string_agg(name, ' > ' order by position) into before from site_flow_steps where site_id = s.id and active;
  perform replace_flow(s.id, steps);
  perform log(me, 'Approval flow of ' || s.code, 'site_flow_steps', s.id::text, before, (select string_agg(x->>'name', ' > ') from jsonb_array_elements(steps) x));
  return null;
end $$;

create or replace function prayog.cmd_savesetting(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  perform super_only(me);
  perform must(a->>'key' in ('internal_items_free', 'notice_text'), 'Unknown setting.');
  update settings set value = a->'value', updated_by = me.id, updated_at = now() where key = a->>'key';
  perform log(me, a->>'key', 'settings', a->>'key', null, a->>'value');
  return null;
end $$;

create or replace function prayog.cmd_savecard(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  perform super_only(me);
  update facility_cards set card_text = coalesce(a->>'text', card_text), hidden = coalesce((a->>'hidden')::boolean, hidden), updated_by = me.id, updated_at = now() where site_type = a->>'type';
  perform log(me, 'Facility card ' || (a->>'type'), 'facility_cards', a->>'type', null, coalesce(a->>'text', case when (a->>'hidden')::boolean then 'Hidden' else 'Shown' end));
  return null;
end $$;

-- ------------------------------------------------------------ accounts and organisations
create or replace function prayog.cmd_updateuser(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare u users; next_role text; next_active boolean;
begin
  perform super_only(me);
  select * into u from users where id = (a->>'id')::uuid for update;
  perform must(u.id is not null, 'This user is not listed.');
  next_role := case when a->>'role' is null then u.role else db_role(a->>'role') end;
  perform must(next_role is not null, 'Select a role.');
  next_active := coalesce((a->>'active')::boolean, u.active);
  if u.role = 'super_admin' and u.active and (next_role <> 'super_admin' or not next_active) then
    perform must(exists (select 1 from users where role = 'super_admin' and active and id <> u.id), 'The last active Super Admin cannot be removed or downgraded.');
  end if;
  update users set role = next_role, active = next_active, updated_at = now() where id = u.id;
  perform log(me, 'Changed user ' || u.name, 'users', u.id::text, u.role || ', ' || case when u.active then 'active' else 'inactive' end, next_role || ', ' || case when next_active then 'active' else 'inactive' end);
  return null;
end $$;

create or replace function prayog.cmd_adduser(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare v_name text := trim(coalesce(a->>'name', '')); v_email text := lower(trim(coalesce(a->>'email', ''))); v_role text := db_role(a->>'role'); new_id uuid;
  v_org uuid; org_kind text := case v_role when 'applicant' then 'applicant' when 'site_authority' then 'site_authority' end;
begin
  perform super_only(me);
  perform must(v_name <> '' and v_email ~ '^\S+@\S+\.\S+$' and v_role is not null, 'Name and a valid email are required.');
  perform must(length(coalesce(a->>'password', '')) >= 8, 'The password must have at least 8 characters.');
  -- Applicants and Site Authority users act for an organisation; the other roles have none.
  if org_kind is not null then
    select id into v_org from organisations where id = nullif(a->>'orgId', '')::uuid and kind = org_kind;
    perform must(v_org is not null, 'Select the organisation of this user.');
  end if;
  new_id := create_account(v_email, a->>'password', v_name);
  insert into users (id, org_id, name, email, role) values (new_id, v_org, v_name, v_email, v_role);
  perform log(me, 'Added user', 'users', new_id::text, null, v_name || ', ' || v_role);
  return null;
end $$;

-- Applicants register their own organisation. A Site Authority's organisation is added here.
create or replace function prayog.cmd_addorganisation(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  f jsonb := a->'fields'; new_id uuid;
  v_name text := trim(coalesce(f->>'name', '')); v_pan text := upper(trim(coalesce(f->>'pan', ''))); v_gstin text := upper(trim(coalesce(f->>'gstin', '')));
  v_address text := trim(coalesce(f->>'address', '')); v_person text := trim(coalesce(f->>'authorisedPerson', ''));
  v_email text := lower(trim(coalesce(f->>'email', ''))); v_phone text := trim(coalesce(f->>'phone', ''));
begin
  perform super_only(me);
  perform must(v_name <> '' and v_address <> '' and v_person <> '', 'Name, address and authorised person are required.');
  perform must(v_pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$', 'PAN must be 10 characters, for example AABCS2345B.');
  perform must(v_gstin = '' or v_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$', 'GSTIN must be 15 characters, for example 29AABCS2345B1Z9.');
  perform must(v_email ~ '^\S+@\S+\.\S+$', 'Enter a valid contact email.');
  perform must(v_phone ~ '^\d{10}$', 'Contact phone must have 10 digits.');
  perform must(not exists (select 1 from organisations where pan = v_pan), 'An organisation with this PAN is already registered.');
  insert into organisations (kind, name, pan, gstin, registered_address, authorised_person, contact_email, contact_phone, website)
  values ('site_authority', v_name, v_pan, nullif(v_gstin, ''), v_address, v_person, v_email, v_phone, nullif(trim(f->>'website'), ''))
  returning id into new_id;
  perform log(me, 'Added Site Authority organisation', 'organisations', new_id::text, null, v_name);
  return null;
end $$;

-- The sign-in email is changed by Supabase Auth, which confirms it first; cmd_signedin copies it here afterwards.
create or replace function prayog.cmd_updateprofile(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare v_name text := trim(coalesce(a->>'name', ''));
begin
  perform must(v_name <> '', 'Name is required.');
  perform must(coalesce(a->>'mobile', '') ~ '^\d{10}$', 'Mobile number must have 10 digits.');
  update users set name = v_name, designation = trim(a->>'designation'), mobile = a->>'mobile', updated_at = now() where id = me.id;
  perform log(me, 'Updated My Profile', 'users', me.id::text, concat_ws(', ', me.name, me.mobile), v_name || ', ' || (a->>'mobile'));
  return null;
end $$;

create or replace function prayog.cmd_signedin(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  update users set last_login_at = now(), email = coalesce((select lower(email) from auth.users where id = me.id), email) where id = me.id;
  return me.role;
end $$;

create or replace function prayog.cmd_saveorganisation(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  org organisations; f jsonb := a->'fields'; col record; v text; old text; folder text; doc jsonb;
begin
  perform must(me.role in ('applicant', 'site_authority') and me.org_id is not null, 'Only users of the organisation can edit it.');
  perform must(trim(coalesce(f->>'name', '')) <> '' and trim(coalesce(f->>'address', '')) <> '' and trim(coalesce(f->>'authorisedPerson', '')) <> '', 'Name, address and authorised person are required.');
  perform must(coalesce(f->>'pan', '') ~ '^[A-Z]{5}[0-9]{4}[A-Z]$', 'PAN must be 10 characters, for example AABCS2345B.');
  perform must(coalesce(f->>'gstin', '') = '' or f->>'gstin' ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$', 'GSTIN must be 15 characters, for example 29AABCS2345B1Z9.');
  perform must(coalesce(f->>'email', '') ~ '^\S+@\S+\.\S+$', 'Enter a valid contact email.');
  perform must(coalesce(f->>'phone', '') ~ '^\d{10}$', 'Contact phone must have 10 digits.');
  select * into org from organisations where id = me.org_id for update;
  folder := 'organisations/' || org.id || '/%';
  for col in select * from (values ('name', 'name'), ('pan', 'pan'), ('gstin', 'gstin'), ('address', 'registered_address'), ('authorisedPerson', 'authorised_person'),
      ('email', 'contact_email'), ('phone', 'contact_phone'), ('website', 'website')) c (key, column_name) loop
    v := trim(coalesce(f->>col.key, ''));
    old := trim(coalesce(to_jsonb(org)->>col.column_name, ''));
    continue when v = old;
    perform log(me, col.column_name || ' of ' || org.name, 'organisations', org.id::text, old, v);
    if col.key in ('name', 'pan', 'gstin') then
      update organisation_change_requests set status = 'superseded' where org_id = org.id and field = col.key and status = 'pending';
      insert into organisation_change_requests (org_id, field, old_value, new_value, requested_by) values (org.id, col.key, old, v, me.id);
    else
      execute format('update organisations set %I = $1 where id = $2', col.column_name) using nullif(v, ''), org.id;
    end if;
  end loop;
  update organisations set updated_at = now(), logo_path = case when a->>'logo' like folder then a->>'logo' else logo_path end where id = org.id;
  for doc in select jsonb_array_elements(coalesce(a->'documents', '[]')) loop
    if doc->>'path' like folder then
      insert into organisation_documents (org_id, title, file_path, file_type, size_bytes, uploaded_by)
      values (org.id, doc->>'name', doc->>'path', doc->>'type', (doc->>'size')::int, me.id);
    end if;
  end loop;
  return null;
end $$;

create or replace function prayog.cmd_decideorgchange(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare c organisation_change_requests; approved boolean := a->>'status' = 'Approved';
begin
  perform must(me.role in ('admin', 'super_admin'), 'Organisation changes are approved by the Admin or Super Admin.');
  select * into c from organisation_change_requests where id = (a->>'id')::uuid and status = 'pending' for update;
  perform must(c.id is not null, 'This change is no longer pending.');
  update organisation_change_requests set status = case when approved then 'approved' else 'declined' end, decided_by = me.id, decided_at = now() where id = c.id;
  if approved then
    execute format('update organisations set %I = $1, updated_at = now() where id = $2', c.field) using nullif(c.new_value, ''), c.org_id;
  end if;
  perform log(me, (a->>'status') || ' organisation change', 'organisations', c.org_id::text, c.old_value, c.new_value);
  return null;
end $$;

create or replace function prayog.cmd_addsystem(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare v_name text := trim(coalesce(a->>'name', '')); weight numeric := (a->>'weightKg')::numeric; new_id uuid;
begin
  perform must(me.role = 'applicant' and me.org_id is not null, 'Only an Applicant adds systems.');
  perform must(v_name <> '' and weight > 0, 'Name and take-off weight are required.');
  insert into systems (org_id, name, category, takeoff_weight_kg) values (me.org_id, v_name, lower(a->>'category'), weight) returning id into new_id;
  perform log(me, 'Added system', 'systems', new_id::text, null, v_name);
  return null;
end $$;

create or replace function prayog.cmd_uploaddoc(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  s sites; doc_id uuid; kind text; v_version text := trim(coalesce(a->>'version', '')); issuer text := trim(coalesce(a->>'authority', ''));
  approved boolean := me.role = 'super_admin';
begin
  perform must(v_version <> '' and issuer <> '' and coalesce(a->>'issued', '') <> '' and a->>'file' like 'documents/%.pdf', 'Document, version, issuing authority and a PDF file are required.');
  if coalesce(a->>'siteCode', '') <> '' then
    s := site_for(a->>'siteCode');
    perform must(me.role = 'super_admin' or manages(me, s.id), 'Only the Site Authority of this Test Site or the Super Admin can upload.');
    kind := case when a->>'tab' = 'Site Instructions' then 'site_safety_instructions' else 'site_sop' end;
    select id into doc_id from safety_documents where site_id = s.id and doc_type = kind;
    if doc_id is null then
      insert into safety_documents (doc_type, tab, title, site_id, position) values (kind, 'Site SOPs', a->>'title', s.id, 0) returning id into doc_id;
    end if;
  else
    perform super_only(me);
    doc_id := (a->>'docId')::uuid;
  end if;
  perform must(not exists (select 1 from safety_document_versions where document_id = doc_id and version = v_version), 'This version number is already used for this document.');
  -- A Super Admin upload is shown at once. A Site Authority upload waits for approval.
  insert into safety_document_versions (document_id, version, issued_on, issuing_authority, file_path, status, approved_by, approved_at, uploaded_by)
  values (doc_id, v_version, (a->>'issued')::date, issuer, a->>'file', case when approved then 'approved' else 'uploaded' end,
    case when approved then me.id end, case when approved then now() end, me.id);
  perform log(me, 'Uploaded ' || (a->>'title'), 'safety_document_versions', doc_id::text, null, 'Version ' || v_version);
  return case when approved then 'Uploaded. Earlier versions are kept.' else 'Uploaded. It is shown after the Super Admin approves it.' end;
end $$;

create or replace function prayog.cmd_approvedoc(me prayog.users, a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
begin
  perform super_only(me);
  update safety_document_versions set status = 'approved', approved_by = me.id, approved_at = now() where id = (a->>'versionId')::uuid;
  perform log(me, 'Approved safety document', 'safety_document_versions', a->>'versionId');
  return null;
end $$;

-- A new organisation and its first user, for a person who has just signed up with Supabase Auth.
create or replace function prayog.register(a jsonb) returns text language plpgsql set search_path = prayog, extensions, pg_temp as $$
declare
  v_email text; v_org text := trim(coalesce(a->>'org', '')); v_pan text := upper(trim(coalesce(a->>'pan', ''))); v_name text := trim(coalesce(a->>'name', ''));
  v_mobile text := coalesce(a->>'mobile', ''); org_id uuid; me users;
begin
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  perform must(v_email is not null, 'Sign in first.');
  perform must(not exists (select 1 from users where id = auth.uid() or email = v_email::citext), 'This account is already registered.');
  perform must(v_org <> '' and v_name <> '', 'Organisation name and contact name are required.');
  perform must(v_pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$', 'PAN must be 10 characters, for example AABCS2345B.');
  perform must(v_mobile ~ '^\d{10}$', 'Mobile number must have 10 digits.');
  perform must(not exists (select 1 from organisations where pan = v_pan), 'An organisation with this PAN is already registered.');
  insert into organisations (kind, name, pan, authorised_person, contact_email, contact_phone) values ('applicant', v_org, v_pan, v_name, v_email, v_mobile) returning id into org_id;
  insert into users (id, org_id, name, email, mobile, role, email_verified_at) values (auth.uid(), org_id, v_name, v_email, v_mobile, 'applicant', now()) returning * into me;
  perform log(me, 'Registered organisation', 'organisations', org_id::text, null, v_org);
  return 'applicant';
end $$;

-- ------------------------------------------------------------ the three functions the app calls
create or replace function public.prayog_act(name text, a jsonb) returns text language plpgsql security definer set search_path = prayog, extensions, pg_temp as $$
declare me users; out text; fn text := 'cmd_' || lower(name);
begin
  if name = 'register' then return register(a); end if;
  select * into me from users u where u.id = auth.uid() and u.active;
  perform must(me.id is not null, 'Sign in first.');
  perform must(name ~ '^[a-zA-Z]+$' and to_regprocedure(format('prayog.%I(prayog.users, jsonb)', fn)) is not null, 'Unknown action.');
  execute format('select prayog.%I($1, $2)', fn) into out using me, a;
  return out;
end $$;

-- Everything the screens show, limited to what the caller may see. Nothing else leaves the database.
create or replace function public.prayog_load() returns jsonb language plpgsql stable security definer set search_path = prayog, extensions, pg_temp as $$
declare me users; staff boolean; boss boolean; mine uuid[]; readable uuid[]; seen uuid[];
begin
  select * into me from users u where u.id = auth.uid() and u.active;
  staff := coalesce(me.role in ('admin', 'super_admin'), false);
  boss := coalesce(me.role = 'super_admin', false);
  mine := array(select su.site_id from site_users su where su.user_id = me.id and me.role = 'site_authority');
  readable := array(select b.id from bookings b where staff or (me.role = 'applicant' and b.org_id = me.org_id) or b.site_id = any (mine)
    or exists (select 1 from booking_steps st join booking_step_approvers ap on ap.booking_step_id = st.id where st.booking_id = b.id and ap.user_id = me.id));
  seen := array(select s.id from sites s where s.status in ('published', 'suspended') or staff or s.id = any (mine)
    or exists (select 1 from bookings b where b.id = any (readable) and b.site_id = s.id));

  return jsonb_build_object(
    'me', me.id,
    'users', coalesce((select jsonb_agg(to_jsonb(u) order by u.created_at) from users u where boss or u.id = me.id), '[]'),
    'orgs', coalesce((select jsonb_agg(case when staff or o.id = me.org_id then to_jsonb(o)
        else jsonb_build_object('id', o.id, 'name', o.name, 'kind', o.kind, 'logo_path', o.logo_path) end order by o.created_at)
      from organisations o where staff or o.id = me.org_id or o.id in (select s.authority_org_id from sites s where s.id = any (seen))), '[]'),
    'orgFiles', coalesce((select jsonb_agg(jsonb_build_object('org_id', d.org_id, 'title', d.title) order by d.uploaded_at) from organisation_documents d where staff or d.org_id = me.org_id), '[]'),
    'systems', coalesce((select jsonb_agg(to_jsonb(y) order by y.created_at) from systems y
      where (staff or y.org_id = me.org_id or y.id in (select bs.system_id from booking_systems bs where bs.booking_id = any (readable)))), '[]'),
    'sites', coalesce((select jsonb_agg(to_jsonb(s) - 'boundary' - 'operating_area' order by s.site_type desc, s.number) from sites s where s.id = any (seen)), '[]'),
    'siteUsers', coalesce((select jsonb_agg(to_jsonb(su)) from site_users su where su.site_id = any (seen) and (staff or su.user_id = me.id)), '[]'),
    'items', coalesce((select jsonb_agg(to_jsonb(i) - 'geometry') from items i where i.site_id = any (seen) and i.retired_at is null), '[]'),
    'providers', coalesce((select jsonb_agg(to_jsonb(p)) from item_providers p join items i on i.id = p.item_id where staff or i.site_id = any (mine)), '[]'),
    'conflicts', coalesce((select jsonb_agg(to_jsonb(c)) from item_conflicts c join items i on i.id = c.item_a where i.site_id = any (seen)), '[]'),
    'counters', coalesce((select jsonb_agg(to_jsonb(c)) from item_counters c where c.site_id = any (seen)), '[]'),
    'steps', coalesce((select jsonb_agg(to_jsonb(f) order by f.position) from site_flow_steps f where f.active and f.site_id = any (seen)), '[]'),
    'approvers', coalesce((select jsonb_agg(to_jsonb(ap)) from site_flow_step_approvers ap join site_flow_steps f on f.id = ap.step_id where f.active and f.site_id = any (seen)), '[]'),
    'blocks', coalesce((select jsonb_agg(to_jsonb(k) order by k.from_date) from site_blocks k where k.site_id = any (seen)), '[]'),
    'media', coalesce((select jsonb_agg(to_jsonb(m) order by m.position) from site_media m where m.site_id = any (seen)), '[]'),
    'documents', coalesce((select jsonb_agg(to_jsonb(d) order by d.position) from safety_documents d where d.site_id is null or d.site_id = any (seen)), '[]'),
    -- Until a version is approved, only the Super Admin and the site's own Authority see it.
    'versions', coalesce((select jsonb_agg(to_jsonb(v) order by v.uploaded_at) from safety_document_versions v join safety_documents d on d.id = v.document_id
      where v.status = 'approved' or boss or d.site_id = any (mine)), '[]'),
    -- Bookings the caller may not read appear only as "these items are taken then", for the slot calendar.
    'bookings', coalesce((select jsonb_agg(
        case when b.id = any (readable) then (to_jsonb(b) - 'flight_area') || jsonb_build_object('full', true,
               'applicant', (select jsonb_build_object('name', u.name, 'designation', u.designation, 'email', u.email, 'mobile', u.mobile) from users u where u.id = b.requested_by),
               'contact', jsonb_build_object('person', b.org_authorised_person, 'email', b.org_contact_email, 'phone', b.org_contact_phone, 'website', b.org_website))
             else jsonb_build_object('id', b.id, 'full', false, 'site_id', b.site_id, 'site_code', b.site_code, 'status', b.status) end
        || jsonb_build_object('d_from', to_char(b.starts_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), 't_from', to_char(b.starts_at at time zone 'Asia/Kolkata', 'HH24:MI'),
             'd_to', to_char(b.ends_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), 't_to', to_char(b.ends_at at time zone 'Asia/Kolkata', 'HH24:MI'))
        order by b.submitted_at desc, b.reference_no desc)
      from bookings b where b.id = any (readable) or (b.status not in ('declined', 'cancelled') and b.site_id = any (seen))), '[]'),
    'lines', coalesce((select jsonb_agg(
        case when b.id = any (readable) then to_jsonb(l)
             else jsonb_build_object('booking_id', l.booking_id, 'item_code', l.item_code, 'unit', l.unit, 'quantity', l.quantity, 'units', l.units, 'provided_by', l.provided_by, 'item_name', '', 'rate', 0, 'amount', 0) end
        order by array_position(array['P', 'A', 'E', 'S'], left(split_part(l.item_code, '/', 2), 1)), length(l.item_code), l.item_code)
      from booking_items l join bookings b on b.id = l.booking_id where b.id = any (readable) or (b.status not in ('declined', 'cancelled') and b.site_id = any (seen))), '[]'),
    'bookingSystems', coalesce((select jsonb_agg(to_jsonb(bs)) from booking_systems bs where bs.booking_id = any (readable)), '[]'),
    'bookingSteps', coalesce((select jsonb_agg(to_jsonb(st) order by st.position) from booking_steps st where st.booking_id = any (readable)), '[]'),
    'bookingApprovers', coalesce((select jsonb_agg(to_jsonb(ap)) from booking_step_approvers ap join booking_steps st on st.id = ap.booking_step_id where st.booking_id = any (readable)), '[]'),
    'history', coalesce((select jsonb_agg(to_jsonb(h) order by h.occurred_at) from booking_history h where h.booking_id = any (readable)), '[]'),
    'cards', coalesce((select jsonb_agg(to_jsonb(c) order by c.position) from facility_cards c), '[]'),
    'settings', coalesce((select jsonb_agg(jsonb_build_object('key', t.key, 'value', t.value)) from settings t), '[]'),
    'siteCounters', coalesce((select jsonb_agg(to_jsonb(c)) from site_counters c), '[]'),
    'changes', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('by', (select u.name from users u where u.id = c.requested_by)) order by c.requested_at desc)
      from organisation_change_requests c where c.status = 'pending' and (staff or c.org_id = me.org_id)), '[]'),
    'proposals', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('by', (select u.name from users u where u.id = p.proposed_by)) order by p.proposed_at desc)
      from site_change_proposals p where boss or p.site_id = any (mine)), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(x) order by x.occurred_at desc, x.id desc) from (select * from activity_log where staff order by occurred_at desc, id desc limit 300) x), '[]'));
end $$;

-- Who may add a file, by the folder it goes into.
create or replace function public.prayog_may_upload(path text) returns boolean language sql stable security definer set search_path = prayog, extensions, pg_temp as $$
  select exists (select 1 from users u where u.id = auth.uid() and u.active and case split_part(path, '/', 1)
    when 'sites' then u.role = 'super_admin'
    when 'organisations' then u.org_id::text = split_part(path, '/', 2)
    when 'documents' then u.role in ('super_admin', 'site_authority')
    when 'bookings' then exists (select 1 from bookings b join booking_steps st on st.booking_id = b.id and st.status = 'open'
                                 where b.reference_no = split_part(path, '/', 2) and u.id = any (approvers_of(b, st)))
    else false end)
$$;

revoke all on function public.prayog_act(text, jsonb) from public, anon;
revoke all on function public.prayog_load() from public;
revoke all on function public.prayog_may_upload(text) from public, anon;
grant execute on function public.prayog_act(text, jsonb) to authenticated;
grant execute on function public.prayog_load() to anon, authenticated;
grant execute on function public.prayog_may_upload(text) to authenticated;
notify pgrst, 'reload schema';
