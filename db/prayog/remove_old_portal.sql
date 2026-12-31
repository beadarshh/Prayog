-- Removes the older portal's views, tables and functions from "public". Permanent, with all their rows.
-- Keeps the "prayog" schema and the three prayog_* functions the app calls. Run once in the Supabase SQL Editor.
begin;

drop view if exists public.busy_claims, public.live_sites;

drop table if exists public.approvals, public.claims, public.bookings, public.site_items, public.sites,
  public.drones, public.profiles, public.orgs;

drop function if exists
  public.admin_review_org(uuid, text, text),
  public.admin_users(),
  public.app_org(),
  public.app_role(),
  public.cancel_booking(uuid),
  public.decide_approval(uuid, text, text),
  public.pay_booking(uuid),
  public.place_hold(uuid, jsonb, integer),
  public.portal_create_user(text, text, text, text, text, uuid),
  public.portal_register(text, jsonb, text, text, text, text),
  public.release_expired_holds(),
  public.request_booking(uuid, uuid, timestamptz, timestamptz, integer, uuid[], jsonb, jsonb),
  public.save_site(uuid, jsonb, jsonb, jsonb, jsonb),
  public.set_site_live(uuid, boolean, boolean),
  public.site_availability(uuid, timestamptz, timestamptz, integer),
  public.site_problems(uuid);

commit;
