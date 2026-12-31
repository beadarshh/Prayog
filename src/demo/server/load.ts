import "server-only";
import type { Booking, DemoData, Doc, Event, Item, Letter, Role, Site, SiteType, Step, User } from "../data";
import { addDays } from "../logic";
import { authClient } from "./auth";
import { publicUrl } from "./files";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const UI_ROLE: Record<string, Role> = { applicant: "applicant", site_authority: "authority", approver: "approver", admin: "admin", super_admin: "superadmin" };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayText = (d: number[] | null) =>
  !d?.length ? undefined : d.length === 7 ? "All days" : d.join() === "1,2,3,4,5" ? "Monday to Friday" : d.map((n) => DAY_NAMES[n]).join(", ");
const unit = (v: number | null, u: string) => (v === null ? undefined : `${v} ${u}`);
const group = <T extends Row>(rows: T[], key: string) => rows.reduce<Record<string, T[]>>((m, r) => ((m[r[key]] ??= []).push(r), m), {});

const iso = (at: string) => new Date(at).toISOString();

// Everything the screens show. The database returns only what the signed-in user may see (prayog_load in api.sql).
export async function loadData(): Promise<{ data: DemoData; userId: string | null }> {
  const { data: all, error } = await (await authClient()).rpc("prayog_load");
  if (error) throw new Error(`The data could not be read: ${error.message}`);
  const userId: string | null = all.me;
  const { orgs, users, systems, sites, siteUsers, items, providers, conflicts, counters, steps, approvers, blocks, media, documents, versions, bookings, lines, bookingSystems, bookingSteps, bookingApprovers, history, cards, settings, siteCounters, changes, proposals, log, orgFiles } =
    all as Record<string, Row[]>;

  const providerOf = Object.fromEntries(providers.map((p) => [p.item_id, p]));
  const itemCode = Object.fromEntries(items.map((i) => [i.id, `${i.letter}${i.number}`]));
  const bySite = { items: group(items, "site_id"), users: group(siteUsers, "site_id"), counters: group(counters, "site_id"), steps: group(steps, "site_id"), blocks: group(blocks, "site_id"), media: group(media, "site_id") };
  const stepUsers = group(approvers, "step_id");

  // Bookings, and which of them this user may read in full.
  const linesOf = group(lines, "booking_id");
  const stepsOf = group(bookingSteps, "booking_id");
  const historyOf = group(history, "booking_id");
  const systemsOf = group(bookingSystems, "booking_id");
  const approversOf = group(bookingApprovers, "booking_step_id");
  const siteById = Object.fromEntries(sites.map((s) => [s.id, s]));

  const versionNames = Object.fromEntries(versions.map((v) => [v.id, v.version]));

  const outBookings: Booking[] = [];
  for (const b of bookings) {
    const taken = (linesOf[b.id] ?? []).map((l) => ({
      itemId: l.item_code.split("/")[1], name: l.item_name, unit: l.unit, qty: l.quantity, units: l.units, rate: l.rate, providedBy: l.provided_by, amount: l.amount,
    }));
    const slot = { from: b.d_from, to: b.d_to, start: b.t_from, end: b.t_to };
    if (!b.full) {
      // Only which items are taken and when, for the slot calendar.
      outBookings.push({
        ref: "", siteCode: b.site_code, orgId: "", userId: "", systemIds: [], ...slot, purpose: "", total: 0, flow: [], history: [],
        lines: taken.map((l) => ({ ...l, name: "", rate: 0, amount: 0 })), orgSnapshot: { name: "", pan: "", gstin: "", address: "" }, safety: { at: null, sopVersion: null },
      });
      continue;
    }
    const flow: Step[] = (stepsOf[b.id] ?? []).map((s) => ({
      id: s.id, name: s.name, who: s.approver_title, condition: "always", days: s.target_days ?? undefined, needsDoc: s.needs_document,
      assignee: s.assignee_type === "site_authority" ? "authority" : (approversOf[s.id] ?? []).map((a) => a.user_id),
    }));
    outBookings.push({
      ref: b.reference_no, siteCode: b.site_code, orgId: b.org_id, userId: b.requested_by, systemIds: (systemsOf[b.id] ?? []).map((s) => s.system_id), ...slot,
      purpose: b.purpose ?? "", lines: taken, total: b.total_amount, flow,
      applicant: { name: b.applicant.name, designation: b.applicant.designation ?? "", email: b.applicant.email, mobile: b.applicant.mobile ?? "" },
      contact: { person: b.contact.person, email: b.contact.email, phone: b.contact.phone, website: b.contact.website ?? "" },
      height: b.max_altitude_m ?? undefined, mode: b.flight_mode ?? undefined,
      history: (historyOf[b.id] ?? []).map((e) => ({
        step: e.booking_step_id ?? (e.event === "paid" ? "payment" : e.event), decision: e.event as Event["decision"], userId: e.user_id, role: e.role,
        at: iso(e.occurred_at), remarks: e.remarks ?? undefined,
      })),
      orgSnapshot: { name: b.org_name, pan: b.org_pan, gstin: b.org_gstin ?? "", address: b.org_address ?? "" },
      safety: { at: iso(b.safety_acknowledged_at), sopVersion: versionNames[b.sop_version_id] ?? null },
    });
  }

  const outSites: Site[] = sites.map((s) => {
    const assigned = (bySite.users[s.id] ?? []).map((u) => u.user_id);
    const outItems: Item[] = (bySite.items[s.id] ?? []).map((i) => ({
      id: `${i.letter}${i.number}`, name: i.name, unit: i.unit, rate: i.rate, providedBy: i.provided_by,
      ...(providerOf[i.id]
        ? { providerName: providerOf[i.id].provider_name, providerContact: [providerOf[i.id].contact_person, providerOf[i.id].phone].filter(Boolean).join(", ") || "To be updated" }
        : {}),
      ...(i.letter === "S" ? { quantity: i.quantity } : {}),
      ...(i.pad_type ? { padType: i.pad_type } : {}),
      ...(i.letter === "A" ? { altitude: unit(i.altitude_limit_m, "m"), los: i.flight_mode, notam: i.notam_required, zone: i.airspace_zone ?? undefined } : {}),
      conflicts: conflicts.flatMap((c) => (c.item_a === i.id ? [itemCode[c.item_b]] : c.item_b === i.id ? [itemCode[c.item_a]] : [])).filter(Boolean),
    }));
    const itemCounters = { P: 0, A: 0, E: 0, S: 0 };
    for (const c of bySite.counters[s.id] ?? []) itemCounters[c.letter as Letter] = c.last_number;
    const photos = (bySite.media[s.id] ?? []).filter((m) => m.kind === "photo").map((m) => publicUrl(m.file_path)!);
    const map = (bySite.media[s.id] ?? []).filter((m) => m.kind === "site_map").at(-1);
    return {
      code: s.code, type: s.site_type as SiteType, name: s.name, location: s.location, state: s.state, address: s.address ?? undefined,
      coordinates: s.latitude !== null && s.longitude !== null ? `${s.latitude}, ${s.longitude}` : undefined,
      status: cap(s.status) as Site["status"],
      collaborator: s.collaborator_name || s.collaborator_logo_path ? { name: s.collaborator_name ?? "", logo: publicUrl(s.collaborator_logo_path), logoApproved: s.collaborator_logo_approved } : undefined,
      authorityOrgId: s.authority_org_id ?? undefined,
      authorityUsers: assigned,
      contacts: { person: s.contact_person ?? undefined, phone: s.contact_phone ?? undefined, email: s.contact_email ?? undefined, controlRoom: s.control_room_phone ?? undefined },
      specs: {
        hours: s.opens_at && s.closes_at ? `${s.opens_at.slice(0, 5)} to ${s.closes_at.slice(0, 5)}` : undefined, days: dayText(s.operating_days),
        weight: unit(s.max_takeoff_weight_kg, "kg"), altitude: unit(s.max_altitude_m, "m"), runwayLength: unit(s.runway_length_m, "m"),
        runwaySurface: s.runway_surface ?? undefined, elevation: unit(s.elevation_m, "m"), network: s.network_coverage ?? undefined,
      },
      airspace: { los: s.flight_modes?.join(", "), notam: s.notam_requirement ?? undefined, zone: s.airspace_zone ?? undefined },
      nearby: {
        airport: s.airport_name ?? undefined, airportKm: s.airport_distance_km?.toString(), hospital: s.hospital_name ?? undefined,
        hospitalKm: s.hospital_distance_km?.toString(), fire: s.fire_station_name ?? undefined, fireKm: s.fire_station_distance_km?.toString(),
      },
      photos, siteMap: map ? publicUrl(map.file_path) : undefined,
      ratesApproved: s.rates_approved, sample: s.is_sample, items: outItems, itemCounters,
      steps: (bySite.steps[s.id] ?? []).map((f) => ({
        id: f.id, name: f.name, who: f.approver_title, condition: f.condition, days: f.target_days ?? undefined, needsDoc: f.needs_document,
        assignee: f.assignee_type === "site_authority" ? ("authority" as const) : (stepUsers[f.id] ?? []).map((a) => a.user_id),
      })),
      blocked: (bySite.blocks[s.id] ?? []).flatMap((block) => {
        const out: string[] = [];
        for (let d = block.from_date; d <= block.to_date; d = addDays(d, 1)) out.push(d);
        return out;
      }),
    };
  });

  const versionsOf = group(versions, "document_id");
  const docs: Doc[] = documents.map((d) => ({
    id: d.id, title: d.title, siteCode: d.site_id ? siteById[d.site_id]?.code : undefined,
    tab: d.doc_type === "site_safety_instructions" ? ("Site Instructions" as const) : d.tab,
    versions: (versionsOf[d.id] ?? []).map((v) => ({ id: v.id, version: v.version, issued: v.issued_on, authority: v.issuing_authority, file: `${d.title} ${v.version}.pdf`, data: publicUrl(v.file_path), pending: v.status !== "approved" })),
  }));

  const outOrgs = orgs.map((o) => ({
    id: o.id, name: o.name, kind: o.kind === "site_authority" ? ("authority" as const) : ("applicant" as const),
    pan: o.pan ?? "", gstin: o.gstin ?? "", address: o.registered_address ?? "", authorisedPerson: o.authorised_person ?? "",
    email: o.contact_email ?? "", phone: o.contact_phone ?? "", website: o.website ?? "", logo: publicUrl(o.logo_path),
    documents: orgFiles.filter((f) => f.org_id === o.id).map((f) => f.title as string),
  }));

  const outUsers: User[] = users.map((u) => ({ id: u.id, name: u.name, designation: u.designation ?? "", mobile: u.mobile ?? "", email: u.email, role: UI_ROLE[u.role], orgId: u.org_id ?? undefined, active: u.active }));

  const setting = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  return {
    userId,
    data: {
      sites: outSites,
      orgs: outOrgs,
      users: outUsers,
      systems: systems.map((s) => ({ id: s.id, orgId: s.org_id, name: s.name, category: cap(s.category), weightKg: Number(s.takeoff_weight_kg) })),
      bookings: outBookings,
      docs,
      cards: cards.map((c) => ({ type: c.site_type as SiteType, title: c.title, text: c.card_text, hidden: c.hidden })),
      orgChanges: changes.map((c) => ({ id: c.id, orgId: c.org_id, field: c.field, old: c.old_value ?? "", value: c.new_value, by: c.by, at: iso(c.requested_at), status: "Pending" as const })),
      proposals: proposals.map((p) => ({ id: p.id, siteCode: siteById[p.site_id]?.code, text: p.description, by: p.by, at: iso(p.proposed_at), status: cap(p.status) as "Pending" | "Accepted" | "Declined" })),
      log: log.map((l) => ({ at: iso(l.occurred_at), user: l.actor_name, action: l.action, old: l.old_value ?? "", value: l.new_value ?? "" })),
      settings: { internalItemsFree: setting.internal_items_free !== false, notice: setting.notice_text ?? "" },
      siteCounters: Object.fromEntries(siteCounters.map((c) => [c.site_type, c.last_number])) as DemoData["siteCounters"],
      serial: 0,
    },
  };
}
