// Development tool: creates the Prayog schema, fills it with the demo data of src/demo/data.ts, and installs the database
// functions and storage rules the app calls. The app itself never uses these settings.
//
//   npm run db:prayog              first-time setup of the "prayog" schema
//   npm run db:prayog -- --check   do the same, run the checks, then undo it all
//   npm run db:prayog -- --api     only reinstall the functions and storage rules (after editing api.sql or storage.sql)
//
// Needs DATABASE_URL and DEMO_PASSWORD in .env.local (--api needs only DATABASE_URL). It stops if the schema already exists and changes nothing outside
// it except the demo sign-in accounts. It works in one transaction: the whole checked data set is loaded, or nothing is.

import fs from "node:fs";
import pg from "pg";
import { seed, FLOW_TEMPLATES } from "../src/demo/data.ts";

const { DATABASE_URL, DEMO_PASSWORD } = process.env;
const schema = process.env.PRAYOG_SCHEMA || "prayog";
const check = process.argv.includes("--check");
const apiOnly = process.argv.includes("--api");
if (!DATABASE_URL || (!apiOnly && !DEMO_PASSWORD)) throw new Error("DATABASE_URL and DEMO_PASSWORD are required in .env.local.");
if (!/^[a-z_]+$/.test(schema)) throw new Error("PRAYOG_SCHEMA may contain only letters and underscores.");

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
const db = new pg.Client({ connectionString: DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false } });
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
async function insert(table, row, returning = "id") {
  const keys = Object.keys(row);
  const sql = `insert into ${table} (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")})${returning ? ` returning ${returning}` : ""}`;
  const [out] = await q(sql, Object.values(row));
  return out?.[returning];
}

const ROLES = { applicant: "applicant", authority: "site_authority", approver: "approver", admin: "admin", superadmin: "super_admin" };
const number = (text) => (/\d/.test(text ?? "") ? Number(text.match(/\d+(\.\d+)?/)[0]) : null);
const DAYS = { "All days": [0, 1, 2, 3, 4, 5, 6], "Monday to Friday": [1, 2, 3, 4, 5] };

async function account(email, name) {
  const [found] = await q("select id from auth.users where lower(email) = $1", [email]);
  if (found) {
    await q("update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')), updated_at = now() where id = $1", [found.id, DEMO_PASSWORD]);
    return found.id;
  }
  const [{ id }] = await q("select gen_random_uuid() id");
  await q(
    `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
       created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
       phone_change, phone_change_token, reauthentication_token)
     values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('name', $4::text), now(), now(), '', '', '', '', '', '', '', '')`,
    [id, email, DEMO_PASSWORD, name],
  );
  await q(
    `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
     values (gen_random_uuid(), $1::uuid, $1::text, jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true), 'email', now(), now(), now())`,
    [id, email],
  );
  return id;
}

const sql = (name) => fs.readFileSync(new URL(`../db/prayog/${name}`, import.meta.url), "utf8");

// The functions live in "public" under fixed names, so they are installed only for the real schema.
async function installApi() {
  if (schema !== "prayog") return;
  await q(sql("api.sql"));
  await q(sql("storage.sql"));
}

async function load() {
  await q(sql("schema.sql").replace(/\bprayog\b/g, schema));

  const orgs = {};
  for (const o of seed.orgs)
    orgs[o.id] = await insert("organisations", {
      kind: o.kind === "authority" ? "site_authority" : "applicant", name: o.name, pan: o.pan, gstin: o.gstin || null, registered_address: o.address,
      authorised_person: o.authorisedPerson, contact_email: o.email, contact_phone: o.phone, website: o.website || null,
    });

  const users = {};
  for (const u of seed.users) {
    users[u.id] = await account(u.email, u.name);
    await insert("users", { id: users[u.id], org_id: u.orgId ? orgs[u.orgId] : null, name: u.name, designation: u.designation, email: u.email, mobile: u.mobile, role: ROLES[u.role], active: u.active, email_verified_at: new Date() });
  }
  const superId = users["u-super"];

  const systems = {};
  for (const s of seed.systems)
    systems[s.id] = await insert("systems", { org_id: orgs[s.orgId], name: s.name, category: s.category.toLowerCase(), takeoff_weight_kg: s.weightKg });

  const sites = {}, items = {};
  for (const s of seed.sites) {
    const [from, to] = (s.specs.hours ?? "").split(" to ");
    sites[s.code] = await insert("sites", {
      code: s.code, site_type: s.type, number: Number(s.code.slice(4)), slug: s.code.toLowerCase(), name: s.name, location: s.location, state: s.state,
      status: s.status.toLowerCase(), published_at: s.status === "Published" ? new Date() : null, authority_org_id: s.authorityOrgId ? orgs[s.authorityOrgId] : null,
      operating_days: DAYS[s.specs.days] ?? null, opens_at: from || null, closes_at: to || null,
      max_altitude_m: number(s.specs.altitude), max_takeoff_weight_kg: number(s.specs.weight), rates_approved: s.ratesApproved, is_sample: Boolean(s.sample), created_by: superId,
    });
    for (const id of s.authorityUsers) await insert("site_users", { site_id: sites[s.code], user_id: users[id], assigned_by: superId }, null);
    for (const i of s.items) {
      const key = `${s.code}/${i.id}`;
      items[key] = await insert("items", {
        site_id: sites[s.code], letter: i.id[0], number: Number(i.id.slice(1)), name: i.name, unit: i.unit, rate: i.rate, provided_by: i.providedBy,
        quantity: i.quantity ?? 1, pad_type: i.padType ?? null, altitude_limit_m: number(i.altitude), flight_mode: i.los ?? null,
        notam_required: Boolean(i.notam),
      });
      if (i.providedBy === "Third Party") await insert("item_providers", { item_id: items[key], provider_name: i.providerName }, null);
    }
    for (const [letter, last] of Object.entries(s.itemCounters)) await insert("item_counters", { site_id: sites[s.code], letter, last_number: last }, null);
    for (const i of s.items)
      for (const other of i.conflicts) {
        const [a, b] = [items[`${s.code}/${i.id}`], items[`${s.code}/${other}`]].sort();
        await q("insert into item_conflicts (item_a, item_b, created_by) values ($1, $2, $3) on conflict do nothing", [a, b, superId]);
      }
    for (const [position, st] of s.steps.entries()) {
      const id = await insert("site_flow_steps", {
        site_id: sites[s.code], position: position + 1, name: st.name, approver_title: st.who, assignee_type: st.assignee === "authority" ? "site_authority" : "users",
        condition: st.condition, target_days: st.days ?? null, needs_document: st.needsDoc,
      });
      if (st.assignee !== "authority") for (const u of st.assignee) await insert("site_flow_step_approvers", { step_id: id, user_id: users[u] }, null);
    }
  }
  for (const [site_type, last_number] of Object.entries(seed.siteCounters)) await insert("site_counters", { site_type, last_number }, null);

  for (const [name, steps] of Object.entries(FLOW_TEMPLATES)) {
    const template_id = await insert("flow_templates", { name });
    for (const [position, st] of steps.entries())
      await insert("flow_template_steps", { template_id, position: position + 1, name: st.name, approver_title: st.who, assignee_type: st.assignee === "authority" ? "site_authority" : "users", condition: st.condition, needs_document: st.needsDoc });
  }

  for (const [position, d] of seed.docs.entries()) await insert("safety_documents", { doc_type: "guideline", tab: d.tab, title: d.title, position });
  for (const [position, c] of seed.cards.entries()) await insert("facility_cards", { site_type: c.type, title: c.title, card_text: c.text, hidden: c.hidden, position }, null);
  await insert("settings", { key: "internal_items_free", value: JSON.stringify(seed.settings.internalItemsFree) }, null);
  await insert("settings", { key: "notice_text", value: JSON.stringify(seed.settings.notice) }, null);

  await bookings({ orgs, users, systems, sites, items });
  await q("select setval('booking_serial_seq', $1)", [seed.serial]);
  return { users };
}

async function bookings({ orgs, users, systems, sites, items }) {
  for (const b of seed.bookings) {
    const site = seed.sites.find((s) => s.code === b.siteCode);
    const lab = ["CTL", "ENL", "PTL"].includes(site.type);
    const find = (decision) => b.history.find((e) => e.decision === decision);
    const approved = b.history.filter((e) => e.decision === "approved").map((e) => e.step);
    const declined = find("declined"), cancelled = find("cancelled"), completed = find("completed"), paid = find("paid");
    const current = declined || cancelled ? undefined : b.flow[approved.length];
    const status = declined ? "declined" : cancelled ? "cancelled" : completed ? "completed" : !current && (b.total === 0 || paid) ? "confirmed" : "pending";

    // A sample event with no time (payment) is placed one hour after the event before it.
    let last;
    const history = b.history.map((e) => ({ ...e, at: (last = e.at ? new Date(e.at) : new Date(last.getTime() + 3600000)) }));
    const at = (decision, step) => history.find((e) => e.decision === decision && (!step || e.step === step))?.at ?? null;
    const starts = `${b.from}T${b.start}:00+05:30`, ends = `${b.to}T${b.end}:00+05:30`;
    const bvlos = b.lines.some((l) => site.items.find((i) => i.id === l.itemId).los === "BVLOS");

    const org = seed.orgs.find((o) => o.id === b.orgId);
    const id = await insert("bookings", {
      reference_no: b.ref, org_id: orgs[b.orgId], requested_by: users[b.userId], site_id: sites[site.code], starts_at: starts, ends_at: ends, purpose: b.purpose,
      max_altitude_m: lab ? null : 100, flight_mode: lab ? null : bvlos ? "BVLOS" : "VLOS", status, total_amount: b.total, internal_items_free: true,
      org_name: b.orgSnapshot.name, org_pan: b.orgSnapshot.pan, org_gstin: b.orgSnapshot.gstin, org_address: b.orgSnapshot.address,
      org_authorised_person: org.authorisedPerson, org_contact_email: org.email, org_contact_phone: org.phone, org_website: org.website || null,
      site_code: site.code, site_name: site.name, safety_acknowledged_at: b.safety.at, safety_acknowledged_by: users[b.userId],
      submitted_at: at("submitted"), confirmed_at: ["confirmed", "completed"].includes(status) ? at("paid") ?? at("approved") : null,
      completed_at: at("completed"), closed_reason: (declined ?? cancelled)?.remarks ?? null,
    });

    for (const s of b.systemIds) {
      const sys = seed.systems.find((x) => x.id === s);
      await q("insert into booking_systems (booking_id, system_id, name, takeoff_weight_kg, drone_class) select $1, id, name, takeoff_weight_kg, drone_class from systems where id = $2", [id, systems[sys.id]]);
    }

    for (const l of b.lines) {
      const itemId = items[`${site.code}/${l.itemId}`];
      await insert("booking_items", { booking_id: id, item_id: itemId, item_code: `${site.code}/${l.itemId}`, item_name: l.name, unit: l.unit, quantity: l.qty, units: l.units, rate: l.rate, provided_by: l.providedBy, amount: l.amount });
      const released = status === "declined" || status === "cancelled";
      await insert("reservations", {
        booking_id: id, site_id: sites[site.code], item_id: itemId, exclusive: l.itemId[0] !== "S", period: `[${starts},${ends})`, quantity: l.qty,
        status: released ? "released" : status === "pending" ? "held" : "confirmed", released_at: released ? (declined ? at("declined") : at("cancelled")) : null,
      });
    }

    const stepIds = {};
    for (const [i, st] of b.flow.entries()) {
      const done = approved.includes(st.id), stopped = declined?.step === st.id, isOpen = status === "pending" && current?.id === st.id;
      const opened = i === 0 ? at("submitted") : approved.includes(b.flow[i - 1].id) ? at("approved", b.flow[i - 1].id) : null;
      const decided = done ? at("approved", st.id) : stopped ? at("declined", st.id) : null;
      const authority = st.assignee === "authority";
      stepIds[st.id] = await insert("booking_steps", {
        booking_id: id, position: i + 1, name: st.name, approver_title: st.who, assignee_type: authority ? "site_authority" : "users", target_days: st.days ?? null,
        needs_document: st.needsDoc, status: done ? "approved" : stopped ? "declined" : isOpen ? "open" : "waiting", opened_at: opened,
        decided_at: decided, decided_by: decided ? users[authority ? "u-authority" : st.assignee[0]] : null,
      });
      const approvers = authority ? site.authorityUsers : st.assignee;
      if (!authority) for (const u of approvers) await insert("booking_step_approvers", { booking_step_id: stepIds[st.id], user_id: users[u] }, null);
      if (isOpen)
        for (const u of approvers)
          await insert("notifications", { user_id: users[u], booking_id: id, booking_step_id: stepIds[st.id], kind: "step_open", channel: "portal", title: "Approval required", body: `${b.ref}: ${st.name} is pending.` });
    }

    for (const e of history) {
      const step = b.flow.find((s) => s.id === e.step);
      const actor = e.userId ?? (step && step.assignee !== "authority" ? step.assignee[0] : "u-authority");
      await insert("booking_history", { booking_id: id, booking_step_id: stepIds[e.step] ?? null, event: e.decision, user_id: users[actor], role: e.role, occurred_at: e.at, remarks: e.remarks ?? null });
    }
    if (paid) await insert("payments", { booking_id: id, amount: b.total, method: "bank_transfer", reference: "Sample payment", paid_at: at("paid"), recorded_by: users["u-authority"] });
  }
}

// Every part of the demo data must be in the database, and the bookings must agree with themselves.
async function verify() {
  const count = async (table, where = "") => (await q(`select count(*)::int n from ${table} ${where}`))[0].n;
  const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
  const items = seed.sites.flatMap((s) => s.items);
  const expected = [
    ["organisations", seed.orgs.length], ["users", seed.users.length], ["systems", seed.systems.length], ["sites", seed.sites.length],
    ["site_counters", Object.keys(seed.siteCounters).length], ["site_users", sum(seed.sites, (s) => s.authorityUsers.length)],
    ["items", items.length], ["item_counters", seed.sites.length * 4], ["item_providers", items.filter((i) => i.providedBy === "Third Party").length],
    ["flow_templates", Object.keys(FLOW_TEMPLATES).length], ["flow_template_steps", sum(Object.values(FLOW_TEMPLATES), (s) => s.length)],
    ["site_flow_steps", sum(seed.sites, (s) => s.steps.length)], ["safety_documents", seed.docs.length], ["facility_cards", seed.cards.length], ["settings", 2],
    ["bookings", seed.bookings.length], ["booking_systems", sum(seed.bookings, (b) => b.systemIds.length)], ["booking_items", sum(seed.bookings, (b) => b.lines.length)],
    ["reservations", sum(seed.bookings, (b) => b.lines.length)], ["booking_steps", sum(seed.bookings, (b) => b.flow.length)],
    ["booking_history", sum(seed.bookings, (b) => b.history.length)],
  ];
  const problems = [];
  for (const [table, want] of expected) {
    const got = await count(table);
    console.log(`  ${table.padEnd(22)} ${got} of ${want}`);
    if (got !== want) problems.push(`${table}: ${got} rows, expected ${want}`);
  }
  for (const [what, sql] of [
    ["a booking total differs from its items", "select 1 from bookings b where total_amount <> (select sum(amount) from booking_items i where i.booking_id = b.id)"],
    ["a pending booking has neither an open step nor a payment due", "select 1 from bookings b where status = 'pending' and total_amount = 0 and not exists (select 1 from booking_steps s where s.booking_id = b.id and s.status = 'open')"],
    ["a closed booking still holds items", "select 1 from bookings b join reservations r on r.booking_id = b.id where b.status in ('declined','cancelled') and r.status <> 'released'"],
    ["a published site has no items or no approval step", "select 1 from sites s where status = 'published' and (not exists (select 1 from items i where i.site_id = s.id) or not exists (select 1 from site_flow_steps f where f.site_id = s.id))"],
    ["a table refers to a table outside the schema", `select 1 from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_class f on f.oid = c.confrelid where c.contype = 'f' and t.relnamespace = '${schema}'::regnamespace and f.relnamespace not in (t.relnamespace, 'auth'::regnamespace)`],
    ["a user has no sign-in account with the demo password", `select 1 from users u left join auth.users a on a.id = u.id where a.id is null or a.encrypted_password <> extensions.crypt('${DEMO_PASSWORD.replace(/'/g, "''")}', a.encrypted_password)`],
  ])
    if ((await q(sql)).length) problems.push(what);
  if (problems.length) throw new Error(`Checks failed:\n  ${problems.join("\n  ")}`);
}

await db.connect();
try {
  await q("begin");
  if (apiOnly) await installApi();
  else {
    if ((await q("select 1 from pg_namespace where nspname = $1", [schema])).length) throw new Error(`The schema "${schema}" already exists. Nothing was changed.`);
    await load();
    console.log(`Loaded into "${schema}":`);
    await verify();
    await installApi();
  }
  await q(check ? "rollback" : "commit");
  console.log(check ? "All checks passed. Check only: everything was undone." : apiOnly ? "Functions and storage rules installed." : "All checks passed. Saved.");
} catch (e) {
  await q("rollback");
  console.error(e.message, e.detail ?? "", e.where ? `\n${e.where.split("\n")[0]}` : "");
  process.exitCode = 1;
} finally {
  await db.end();
}
