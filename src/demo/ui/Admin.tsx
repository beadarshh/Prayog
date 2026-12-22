/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE_TYPES, type DemoData, type Doc, type DocTab, type Role, type Site, type SiteStatus, type SiteType } from "../data";
import { ROLE_NAMES, currentStep, day, isOverdue, money, siteLabel, slug, sortItems, statusOf, when } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, download, input, readFile, toCsv } from "./common";
import { BookingTable } from "./Bookings";
import { OrgChanges } from "./Account";
import { DocTable, useSiteSops } from "./Safety";
import FlowEditor from "./FlowEditor";
import { missingParts } from "./SiteEditor";

const TODAY = "2026-12-22";
const submittedAt = (b: DemoData["bookings"][number]) => b.history.find((e) => e.decision === "submitted")?.at ?? "";
const open = (b: DemoData["bookings"][number]) => !["Declined", "Cancelled"].includes(statusOf(b));
const count = <T,>(list: T[], key: (x: T) => string) => list.reduce<Record<string, number>>((m, x) => ((m[key(x)] = (m[key(x)] ?? 0) + 1), m), {});

function completeness(data: DemoData, s: Site) {
  const checks: [string, boolean][] = [
    ["photographs", s.photos.length > 0],
    ["SOP", data.docs.some((d) => d.siteCode === s.code && d.versions.length > 0)],
    ["contacts", Boolean(s.contacts.phone || s.contacts.controlRoom)],
    ["approved rates", s.ratesApproved],
    ["Site Authority", s.authorityUsers.length > 0],
    ["items", s.items.length > 0],
    ["nearby services", Boolean(s.nearby.hospital)],
    ["site map", Boolean(s.siteMap)],
  ];
  return { percent: Math.round((100 * checks.filter((c) => c[1]).length) / checks.length), missing: checks.filter((c) => !c[1]).map((c) => c[0]) };
}

export function SuperDashboard() {
  const data = useData();
  const [from, setFrom] = useState("");
  const [state, setState] = useState("");
  const [type, setType] = useState("");
  const published = data.sites.filter((s) => s.status === "Published");
  const statuses = data.bookings.map(statusOf);
  const thirdParty = data.bookings.filter(open).flatMap((b) => b.lines).filter((l) => l.providedBy === "Third Party").reduce((n, l) => n + l.amount, 0);
  const figures: [string, string | number][] = [
    ["Published sites", published.length],
    ["Draft sites", data.sites.filter((s) => s.status === "Draft").length],
    ["Applications this month", data.bookings.filter((b) => submittedAt(b).startsWith(TODAY.slice(0, 7))).length],
    ["Pending approval", data.bookings.filter((b) => statusOf(b) === "Pending" && currentStep(b)).length],
    ["Confirmed bookings", statuses.filter((s) => s === "Confirmed").length],
    ["Registered organisations", data.orgs.filter((o) => o.kind === "applicant").length],
    ["Payable for Third Party items", `₹${thirdParty.toLocaleString("en-IN")}`],
  ];
  const overdue = data.bookings.filter(isOverdue);
  const filtered = data.bookings.filter((b) => {
    const s = data.sites.find((x) => x.code === b.siteCode);
    return (!from || b.from >= from) && (!state || s?.state === state) && (!type || s?.type === type);
  });
  const columns = ["Pending", "Confirmed", "Completed", "Declined", "Cancelled"];
  const upcoming = data.bookings.filter((b) => open(b) && b.from >= TODAY && Date.parse(b.from) - Date.parse(TODAY) <= 14 * 86400000).sort((a, b) => a.from.localeCompare(b.from));
  // Time from the previous event to each approval, by site and step.
  const times: Record<string, number[]> = {};
  for (const b of data.bookings)
    b.history.forEach((e, i) => {
      const before = b.history.slice(0, i).reverse().find((x) => x.at)?.at;
      if (e.decision !== "approved" || !e.at || !before) return;
      (times[`${b.siteCode}|${b.flow.find((s) => s.id === e.step)?.name}`] ??= []).push((Date.parse(e.at) - Date.parse(before)) / 3600000);
    });
  const items = count(data.bookings.flatMap((b) => b.lines.map((l) => `${b.siteCode}/${l.itemId} ${l.name}`)), (x) => x);

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {figures.map(([k, v]) => (
          <li key={k} className="rounded border border-line bg-surface-raised p-3"><p className="text-2xl font-bold text-heading">{v}</p><p className="text-xs text-muted">{k}</p></li>
        ))}
      </ul>
      <p className="text-sm">Published by type: {Object.entries(count(published, (s) => SITE_TYPES[s.type])).map(([k, v]) => `${k} ${v}`).join(", ") || "No data"}</p>
      <Card title="Pending Action">
        <h3 className="mb-1 font-semibold">Overdue approval steps</h3>
        <BookingTable bookings={overdue} data={data} empty="No step is overdue." />
        <h3 className="mb-1 mt-3 font-semibold">Organisation changes</h3>
        <OrgChanges />
        <h3 className="mb-1 mt-3 font-semibold">Site data changes proposed by Site Authorities</h3>
        <Proposals />
      </Card>
      <Card title="Site Data Status">
        <Table head={["Site", "Status", "Complete", "Missing"]} rows={data.sites.map((s) => { const c = completeness(data, s); return [<Link key="s" href={`/app/super-admin/sites/${slug(s.code)}`}>{siteLabel(s)}</Link>, s.status, `${c.percent}%`, c.missing.join(", ") || "Nothing"]; })} />
      </Card>
      <Card title="Applications by Site and Status">
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <Field label="Slot date from"><input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="State"><select className={input} value={state} onChange={(e) => setState(e.target.value)}><option value="">All</option>{[...new Set(data.sites.map((s) => s.state))].map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Site type"><select className={input} value={type} onChange={(e) => setType(e.target.value)}><option value="">All</option>{(Object.keys(SITE_TYPES) as SiteType[]).map((t) => <option key={t} value={t}>{SITE_TYPES[t]}</option>)}</select></Field>
        </div>
        <Table head={["Site", ...columns]} rows={[...new Set(filtered.map((b) => b.siteCode))].sort().map((code) => [code, ...columns.map((c) => filtered.filter((b) => b.siteCode === code && statusOf(b) === c).length)])} />
      </Card>
      <Card title="Upcoming Bookings, Next 14 Days"><BookingTable bookings={upcoming} data={data} /></Card>
      <Card title="Average Approval Time">
        <Table head={["Site", "Step", "Hours"]} rows={Object.entries(times).sort().map(([k, v]) => [...k.split("|"), (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)])} />
      </Card>
      <Card title="Most Requested Items">
        <Table head={["Item", "Applications"]} rows={Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 8)} />
      </Card>
      <Card title="Recent Activity"><LogTable limit={8} /></Card>
    </>
  );
}

export function Proposals() {
  const data = useData();
  const user = useUser()!;
  const decide = (id: string, status: "Accepted" | "Declined") => change((d) => void (d.proposals.find((p) => p.id === id)!.status = status), { user: user.name, action: `${status} site data proposal` });
  return (
    <Table empty="No proposal is pending." head={["Site", "Proposed change", "By", ""]} rows={data.proposals.filter((p) => p.status === "Pending").map((p) => [
      p.siteCode, p.text, `${p.by}, ${when(p.at)}`,
      <span key="a" className="flex gap-2"><button type="button" className={btn2} onClick={() => decide(p.id, "Accepted")}>Accept</button><button type="button" className={btn2} onClick={() => decide(p.id, "Declined")}>Decline</button></span>,
    ])} />
  );
}

export function Sites() {
  const data = useData();
  const user = useUser()!;
  const [pending, setPending] = useState<{ code: string; status: SiteStatus } | null>(null);
  const [handling, setHandling] = useState<Record<string, "keep" | "cancel">>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const upcoming = pending ? data.bookings.filter((b) => b.siteCode === pending.code && b.from >= TODAY && ["Pending", "Confirmed"].includes(statusOf(b))) : [];

  function setStatus(code: string, status: SiteStatus) {
    const site = data.sites.find((s) => s.code === code)!;
    if (status === "Published" && missingParts(site).length) return setError(`${code} cannot be published. Missing: ${missingParts(site).join(", ")}.`);
    setError(null);
    if ((status === "Suspended" || status === "Closed") && data.bookings.some((b) => b.siteCode === code && b.from >= TODAY && ["Pending", "Confirmed"].includes(statusOf(b)))) return (setPending({ code, status }), setHandling({}));
    change((d) => void (d.sites.find((s) => s.code === code)!.status = status), { user: user.name, action: `Status of ${code}`, old: site.status, value: status });
  }
  function apply() {
    const cancelled = upcoming.filter((b) => handling[b.ref] === "cancel");
    if (upcoming.some((b) => !handling[b.ref])) return setError("State how each booking is to be handled.");
    if (cancelled.length && !reason.trim()) return setError("A reason is required to cancel a booking.");
    change((d) => {
      d.sites.find((s) => s.code === pending!.code)!.status = pending!.status;
      for (const b of cancelled) d.bookings.find((x) => x.ref === b.ref)!.history.push({ step: "cancelled", decision: "cancelled", userId: user.id, role: "Super Admin", at: new Date().toISOString(), remarks: reason.trim() });
    }, { user: user.name, action: `${pending!.status} ${pending!.code}`, value: `${cancelled.length} booking(s) cancelled` });
    setPending(null);
    setError(null);
  }
  function duplicate(source: Site) {
    change((d) => {
      const n = ++d.siteCounters[source.type];
      const code = `${source.type}-${String(n).padStart(2, "0")}`;
      d.sites.push({
        code, type: source.type, name: `Copy of ${source.name}`, location: "To be updated", state: source.state, status: "Draft", authorityUsers: [], contacts: {}, specs: {}, airspace: {}, nearby: {}, photos: [], ratesApproved: false,
        items: structuredClone(source.items), itemCounters: { ...source.itemCounters }, steps: structuredClone(source.steps), blocked: [],
      });
    }, { user: user.name, action: "Duplicated site", value: source.code });
  }

  return (
    <>
      <Link href="/app/super-admin/sites/new" className={btn}>Add Site</Link>
      {error && <Notice tone="error">{error}</Notice>}
      {pending && (
        <Card title={`Upcoming bookings of ${pending.code}`}>
          <Table head={["Reference", "Organisation", "Date", "Handling"]} rows={upcoming.map((b) => [b.ref, b.orgSnapshot.name, day(b.from),
            <select key="h" aria-label={`Handling of ${b.ref}`} className={input} value={handling[b.ref] ?? ""} onChange={(e) => setHandling({ ...handling, [b.ref]: e.target.value as "keep" | "cancel" })}><option value="">Select</option><option value="keep">Keep the booking</option><option value="cancel">Cancel the booking</option></select>])} />
          <div className="mt-3 space-y-2">
            <Field label="Reason for cancellation"><input className={input} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <button type="button" className={btn} onClick={apply}>Mark as {pending.status}</button>{" "}
            <button type="button" className={btn2} onClick={() => setPending(null)}>Cancel</button>
          </div>
        </Card>
      )}
      <Card>
        <Table head={["Site", "Name", "Status", "Actions"]} rows={data.sites.map((s) => [
          siteLabel(s), s.name,
          <select key="s" aria-label={`Status of ${s.code}`} className={input} value={s.status} onChange={(e) => setStatus(s.code, e.target.value as SiteStatus)}>{["Draft", "Published", "Suspended", "Closed"].map((x) => <option key={x}>{x}</option>)}</select>,
          <span key="a" className="flex flex-wrap gap-2">
            <Link href={`/app/super-admin/sites/${slug(s.code)}`} className={btn2}>Edit</Link>
            <Link href={`/sites/${slug(s.code)}`} className={btn2}>Preview</Link>
            <button type="button" className={btn2} onClick={() => duplicate(s)}>Duplicate</button>
          </span>,
        ])} />
      </Card>
    </>
  );
}

export function ItemRates() {
  const data = useData();
  const user = useUser()!;
  return (
    <>
      {data.sites.map((s) => (
        <Card key={s.code} title={siteLabel(s)} actions={
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.ratesApproved} onChange={(e) => change((d) => void (d.sites.find((x) => x.code === s.code)!.ratesApproved = e.target.checked), { user: user.name, action: `Rates approved for ${s.code}`, value: e.target.checked ? "Yes" : "No" })} /> Rates approved</label>
        }>
          <Table head={["Code", "Item", "Unit", "Provided By", "Rate (₹)"]} empty="No item added." rows={sortItems(s.items).map((i) => [
            `${s.code}/${i.id}`, i.name, i.unit, i.providedBy,
            <input key="r" type="number" min="0" aria-label={`Rate of ${s.code}/${i.id}`} className={`${input} w-28`} defaultValue={i.rate} onBlur={(e) => { const rate = Number(e.target.value); if (rate !== i.rate && rate >= 0) change((d) => void (d.sites.find((x) => x.code === s.code)!.items.find((x) => x.id === i.id)!.rate = rate), { user: user.name, action: `Rate of ${s.code}/${i.id}`, old: money(i.rate), value: money(rate) }); }} />,
          ])} />
        </Card>
      ))}
    </>
  );
}

export function Flows() {
  const data = useData();
  const [code, setCode] = useState("FTC-01");
  const site = data.sites.find((s) => s.code === code)!;
  return (
    <Card title="Approval Flow">
      <div className="mb-3">
        <Field label="Test Site"><select className={input} value={code} onChange={(e) => setCode(e.target.value)}>{data.sites.map((s) => <option key={s.code} value={s.code}>{siteLabel(s)}</option>)}</select></Field>
      </div>
      <FlowEditor key={code} site={site} />
    </Card>
  );
}

export function Users() {
  const data = useData();
  const user = useUser()!;
  const [f, setF] = useState({ name: "", email: "", role: "approver" as Role });
  const [error, setError] = useState<string | null>(null);
  function update(id: string, patch: { role?: Role; active?: boolean }) {
    setError(change((d) => {
      const u = d.users.find((x) => x.id === id)!;
      const losing = u.role === "superadmin" && u.active && (patch.active === false || (patch.role && patch.role !== "superadmin"));
      if (losing && d.users.filter((x) => x.role === "superadmin" && x.active).length < 2) throw new Error("The last active Super Admin cannot be removed or downgraded.");
      Object.assign(u, patch);
    }, { user: user.name, action: `Changed user ${data.users.find((u) => u.id === id)?.name}`, value: JSON.stringify(patch) }));
  }
  function add() {
    setError(change((d) => {
      if (!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Name and a valid email are required.");
      d.users.push({ id: `u${Date.now()}`, name: f.name.trim(), email: f.email, role: f.role, designation: "", mobile: "", active: true });
    }, { user: user.name, action: "Added user", value: `${f.name}, ${ROLE_NAMES[f.role]}` }));
    setF({ ...f, name: "", email: "" });
  }
  const roles = Object.entries(ROLE_NAMES) as [Role, string][];
  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      <Card title="Users">
        <Table head={["Name", "Email", "Organisation", "Role", "Active"]} rows={data.users.map((u) => [
          u.name, u.email, data.orgs.find((o) => o.id === u.orgId)?.name ?? "",
          <select key="r" aria-label={`Role of ${u.name}`} className={input} value={u.role} onChange={(e) => update(u.id, { role: e.target.value as Role })}>{roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>,
          <input key="a" type="checkbox" aria-label={`${u.name} is active`} checked={u.active} onChange={(e) => update(u.id, { active: e.target.checked })} />,
        ])} />
      </Card>
      <Card title="New User">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email"><input className={input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Role"><select className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <button type="button" className={`${btn} mt-3`} onClick={add}>Add User</button>
      </Card>
    </>
  );
}

// Upload form for common documents (Super Admin) and Site SOPs (Super Admin or the Site Authority of the site).
export function DocUpload({ docs }: { docs: Doc[] }) {
  const user = useUser()!;
  const [id, setId] = useState(docs[0]?.id ?? "");
  const [f, setF] = useState({ version: "", issued: TODAY, authority: "" });
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const doc = docs.find((d) => d.id === id) ?? docs[0];
  async function upload() {
    if (!doc || !file || !f.version.trim() || !f.authority.trim()) return setMsg("Document, version, issuing authority and file are required.");
    const data = await readFile(file);
    setMsg(change((d) => {
      let target = d.docs.find((x) => x.id === doc.id);
      if (!target) d.docs.push((target = { ...doc, versions: [] }));
      target.versions.push({ ...f, file: file.name, data });
    }, { user: user.name, action: `Uploaded ${doc.title}`, value: `Version ${f.version}` }) ?? "Uploaded. Earlier versions are kept.");
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Document"><select className={input} value={doc?.id} onChange={(e) => setId(e.target.value)}>{docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></Field>
        <Field label="Version"><input className={input} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} /></Field>
        <Field label="Date of issue"><input type="date" className={input} value={f.issued} onChange={(e) => setF({ ...f, issued: e.target.value })} /></Field>
        <Field label="Issuing authority"><input className={input} value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} /></Field>
        <Field label="File (PDF)"><input type="file" accept=".pdf" className="text-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      </div>
      {msg && <Notice>{msg}</Notice>}
      <button type="button" className={btn} onClick={upload}>Upload</button>
      {doc && doc.versions.length > 1 && <p className="text-sm text-muted">Earlier versions: {doc.versions.slice(0, -1).map((v) => `${v.version} (${v.issued})`).join(", ")}</p>}
    </div>
  );
}

export function SafetyAdmin() {
  const data = useData();
  const sops = useSiteSops();
  const tabs: DocTab[] = ["Before the Test", "During the Test", "Emergency", "Laboratories and Special Ranges"];
  return (
    <>
      <Card title="Upload"><DocUpload docs={[...data.docs.filter((d) => d.tab !== "Site SOPs"), ...sops]} /></Card>
      {tabs.map((t) => <Card key={t} title={t}><DocTable docs={data.docs.filter((d) => d.tab === t)} /></Card>)}
      <Card title="Site SOPs"><DocTable docs={sops} /></Card>
    </>
  );
}

export function Collaborators() {
  const data = useData();
  return (
    <Card>
      <p className="mb-3 text-sm">Upload only with written approval. Do not upload a crest that contains the Ashoka emblem.</p>
      <Table head={["Site", "Collaborator", "Logo", "Written approval", ""]} rows={data.sites.map((s) => [
        siteLabel(s), s.collaborator?.name || "None",
        s.collaborator?.logo ? <img key="l" src={s.collaborator.logo} alt="" className="h-8" /> : "None",
        s.collaborator?.logoApproved ? "Received" : "Not received",
        <Link key="e" href={`/app/super-admin/sites/${slug(s.code)}`} className={btn2}>Edit (part 2)</Link>,
      ])} />
    </Card>
  );
}

export function Reports() {
  const data = useData();
  const reports: [string, (string | number)[][]][] = [
    ["bookings", [["Reference", "Site", "Organisation", "From", "To", "Total", "Status"], ...data.bookings.map((b) => [b.ref, b.siteCode, b.orgSnapshot.name, b.from, b.to, b.total, statusOf(b)])]],
    ["sites", [["Code", "Name", "Location", "State", "Type", "Status", "Items"], ...data.sites.map((s) => [s.code, s.name, s.location, s.state, SITE_TYPES[s.type], s.status, s.items.length])]],
    ["organisations", [["Name", "PAN", "GSTIN", "Address"], ...data.orgs.map((o) => [o.name, o.pan, o.gstin, o.address])]],
  ];
  return (
    <Card>
      <ul className="space-y-2">
        {reports.map(([name, rows]) => (
          <li key={name}><button type="button" className={btn2} onClick={() => download(`prayog-${name}.csv`, toCsv(rows))}>Download {name} (CSV), {rows.length - 1} rows</button></li>
        ))}
      </ul>
    </Card>
  );
}

export function Settings() {
  const data = useData();
  const user = useUser()!;
  const [notice, setNotice] = useState(data.settings.notice);
  return (
    <>
      <Card title="Portal Settings">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.settings.internalItemsFree} onChange={(e) => change((d) => void (d.settings.internalItemsFree = e.target.checked), { user: user.name, action: "internal_items_free", value: String(e.target.checked) })} /> Internal items are free (internal_items_free)</label>
        <div className="mt-3 space-y-2">
          <Field label="Notice bar text"><input className={input} value={notice} onChange={(e) => setNotice(e.target.value)} /></Field>
          <button type="button" className={btn} onClick={() => change((d) => void (d.settings.notice = notice.trim()), { user: user.name, action: "Notice bar", old: data.settings.notice, value: notice })}>Save Notice</button>
        </div>
      </Card>
      <Card title="Facility Cards on the Home Page">
        <div className="space-y-3">
          {data.cards.map((c, i) => (
            <div key={c.type} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
              <Field label={c.title}><input className={input} defaultValue={c.text} onBlur={(e) => e.target.value !== c.text && change((d) => void (d.cards[i].text = e.target.value), { user: user.name, action: `Card text ${c.title}`, old: c.text, value: e.target.value })} /></Field>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={c.hidden} onChange={(e) => change((d) => void (d.cards[i].hidden = e.target.checked), { user: user.name, action: `${e.target.checked ? "Hid" : "Showed"} card ${c.title}` })} /> Hidden</label>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

export function LogTable({ limit }: { limit?: number }) {
  const data = useData();
  return <Table empty="No activity recorded." head={["User", "Action", "Old value", "New value", "Date and time"]} rows={data.log.slice(0, limit).map((l) => [l.user, l.action, l.old, l.value, when(l.at)])} />;
}
