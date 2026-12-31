/* eslint-disable @next/next/no-img-element */
"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FLOW_TEMPLATES, LAB_TYPES, SITE_TYPES, type Item, type Letter, type Site, type SiteType, type Unit } from "../data";
import { money, near, siteLabel, slug, sortItems } from "../logic";
import { run, useData } from "../store";
import { Card, Field, Notice, Table, btn, btn2, download, input, readFile, fileInput, ZoneSelect, zoneText } from "./common";
import LocationMap from "./LocationMap";
import FlowEditor from "./FlowEditor";
import { SiteDocUploads } from "./Safety";

const UNITS: Unit[] = ["Day", "Room per night", "Person per day", "Vehicle per day"];
const KEEP_CAPITALS = new Set(["CISF", "IAF", "AAI", "IIT", "DFI", "UAS", "RF", "EMI", "EMC", "NOIDA"]);
const titleCase = (s: string) => s.split(/\s+/).map((w) => (w === "NOIDA" ? "Noida" : KEEP_CAPITALS.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(" ");
const allCaps = (s: string) => /[A-Z]{3}/.test(s) && s === s.toUpperCase() && titleCase(s) !== s;

function NameHint({ name, onFix }: { name: string; onFix: (v: string) => void }) {
  if (!allCaps(name)) return null;
  return <button type="button" className="text-xs text-link underline" onClick={() => onFix(titleCase(name))}>Name is in capitals. Change to &quot;{titleCase(name)}&quot;</button>;
}

export function NewSite() {
  const data = useData();
  const router = useRouter();
  const [f, setF] = useState({ type: "FTC" as SiteType, name: "", location: "", state: "", template: "Standard" });
  const [error, setError] = useState<string | null>(null);
  const n = data.siteCounters[f.type] + 1;
  const code = `${f.type}-${String(n).padStart(2, "0")}`;
  async function create() {
    const r = await run("addSite", f);
    if (r.error) setError(r.error);
    else router.push(`/app/super-admin/sites/${r.value}`);
  }
  return (
    <Card title="Basic Details">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Site type">
          <select className={input} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as SiteType })}>
            {(Object.keys(SITE_TYPES) as SiteType[]).map((t) => <option key={t} value={t}>{SITE_TYPES[t]}</option>)}
          </select>
        </Field>
        <Field label="Code (assigned by the system)"><input className={input} value={code} readOnly /></Field>
        <Field label="Site name">
          <input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <NameHint name={f.name} onFix={(name) => setF({ ...f, name })} />
        </Field>
        <Field label="Location"><input className={input} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
        <Field label="State"><input className={input} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
        <Field label="Approval flow template">
          <select className={input} value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })}>
            {Object.keys(FLOW_TEMPLATES).map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="button" className={`${btn} mt-3`} onClick={create}>Save Draft</button>
    </Card>
  );
}

export function missingParts(s: Site): string[] {
  const out: string[] = [];
  if (!s.name || !s.location || !s.state) out.push("basic details");
  if (!s.authorityOrgId || !s.authorityUsers.length) out.push("Site Authority");
  if (!s.items.length) out.push("items");
  if (!s.steps.length) out.push("approval flow");
  return out;
}

// ---------------------------------------------------------------- review
// Everything saved for the site, part by part, so it can be checked before publishing.
function Review({ site, onEdit }: { site: Site; onEdit: (part: number) => void }) {
  const data = useData();
  const lab = LAB_TYPES.includes(site.type);
  const org = data.orgs.find((o) => o.id === site.authorityOrgId);
  const userName = (id: string) => data.users.find((u) => u.id === id)?.name ?? id;
  const list = (rows: [string, React.ReactNode][]) => (
    <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[14rem_1fr]">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt className="text-muted">{label}</dt>
          <dd>{value || <span className="text-muted">Not entered</span>}</dd>
        </Fragment>
      ))}
    </dl>
  );
  const section = (part: number, body: React.ReactNode) => (
    <section className="space-y-2 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-heading">{part + 1}. {PARTS[part]}</h3>
        <button type="button" className={btn2} aria-label={`Edit ${PARTS[part]}`} onClick={() => onEdit(part)}>Edit</button>
      </div>
      {body}
    </section>
  );
  const images = [...site.photos.map((src, i) => [src, `Photograph ${i + 1}`]), ...(site.siteMap ? [[site.siteMap, "Site map"]] : [])];
  return (
    <div className="space-y-3">
      {section(0, list([["Site type", SITE_TYPES[site.type]], ["Code", site.code], ["Site name", site.name], ["Location", site.location], ["State", site.state], ["Coordinates", site.coordinates], ["Address", site.address]]))}
      {section(1, list([
        ["Collaborator name", site.collaborator?.name],
        ["Logo", site.collaborator?.logo && <img src={site.collaborator.logo} alt="Collaborator logo" className="h-12" />],
        ["Written approval received", site.collaborator?.logoApproved ? "Yes" : "No"],
      ]))}
      {section(2, list([["Organisation", org?.name], ["Site Authority users", site.authorityUsers.map(userName).join(", ")], ["Contact person", site.contacts.person], ["Phone", site.contacts.phone], ["Email", site.contacts.email], ["Control room", site.contacts.controlRoom]]))}
      {section(3, list([
        ["Operating hours", site.specs.hours], ["Operating days", site.specs.days],
        ...(lab ? [] : ([["Weight limit", site.specs.weight], ["Altitude limit", site.specs.altitude], ["Runway length", site.specs.runwayLength], ["Runway surface", site.specs.runwaySurface]] as [string, string | undefined][])),
        ["Elevation", site.specs.elevation], ["Network coverage", site.specs.network],
      ]))}
      {section(4, lab ? <p>Not applicable to a laboratory.</p> : list([["Airspace zone", zoneText(site.airspace.zone)], ["VLOS or BVLOS", site.airspace.los], ["NOTAM requirement", site.airspace.notam]]))}
      {section(5, <Table head={["Code", "Item", "Unit", "Rate", "Provided By", "Details", "Conflicts"]} empty="No item added." rows={sortItems(site.items).map((i) => [
        `${site.code}/${i.id}`, i.name, i.unit, money(i.rate), [i.providedBy, i.providerName, i.providerContact].filter(Boolean).join(", "),
        [i.padType, i.altitude, i.los, zoneText(i.zone), i.id.startsWith("A") ? (i.notam ? "NOTAM required" : "NOTAM not required") : "", i.quantity ? `Quantity ${i.quantity}` : ""].filter(Boolean).join(", "),
        i.conflicts.join(", "),
      ])} />)}
      {section(6, <Table head={["Order", "Step", "Approver title", "Approver", "Condition", "Target days", "Document"]} empty="No approval step added." rows={site.steps.map((st, i) => [
        i + 1, st.name, st.who, st.assignee === "authority" ? "Site Authority" : st.assignee.map(userName).join(", "),
        st.condition === "notam" ? "Only with a NOTAM item" : "Always", st.days ?? "", st.needsDoc ? "Required" : "Not required",
      ])} />)}
      {section(7, images.length ? (
        <div className="flex flex-wrap gap-3">
          {images.map(([src, label]) => (
            <figure key={label}><img src={src} alt={label} className="h-24 rounded border border-line" /><figcaption className="text-muted">{label}</figcaption></figure>
          ))}
        </div>
      ) : <p className="text-muted">No photograph or site map added. Uploaded documents are listed in this part.</p>)}
      {section(8, list([["Nearest airport", near(site.nearby.airport, site.nearby.airportKm)], ["Nearest hospital", near(site.nearby.hospital, site.nearby.hospitalKm)], ["Fire station", near(site.nearby.fire, site.nearby.fireKm)]]))}
    </div>
  );
}

// ---------------------------------------------------------------- items
const HEAD = "letter,name,unit,rate,provided_by,provider_name,provider_contact,quantity,pad_type,altitude_limit_m,flight_mode,notam_required,airspace_zone";

function parseCsv(text: string, site: Site) {
  const rows = text.trim().split(/\r?\n/).slice(1);
  const errors: string[] = [];
  const items: Omit<Item, "id" | "conflicts">[] = [];
  const letters: Letter[] = [];
  rows.forEach((row, i) => {
    const [letter, name, unit, rate, by, providerName, providerContact, quantity, padType, altitude, los, notam, zone = ""] = (row.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
    const bad: string[] = [];
    if (!["P", "A", "E", "S"].includes(letter)) bad.push("letter must be P, A, E or S");
    else if (LAB_TYPES.includes(site.type) && (letter === "P" || letter === "A")) bad.push("laboratories take E and S items only");
    if (!name) bad.push("name is required");
    if (!UNITS.includes(unit as Unit)) bad.push(`unit must be one of ${UNITS.join(", ")}`);
    if (!rate || !(Number(rate) >= 0)) bad.push("rate must be a number");
    if (by !== "Internal" && by !== "Third Party") bad.push("provided_by must be Internal or Third Party");
    if (letter === "P" && padType !== "Pad" && padType !== "Runway") bad.push("pad_type must be Pad or Runway");
    if (letter === "A" && (!(Number(altitude) > 0) || (los !== "VLOS" && los !== "BVLOS"))) bad.push("airspace needs altitude_limit_m and flight_mode VLOS or BVLOS");
    if (letter === "A" && !["", "green", "yellow", "red"].includes(zone.toLowerCase())) bad.push("airspace_zone must be green, yellow, red or empty");
    if (bad.length) errors.push(`Row ${i + 2}: ${bad.join("; ")}.`);
    else {
      letters.push(letter as Letter);
      items.push({ name, unit: unit as Unit, rate: Number(rate), providedBy: by as Item["providedBy"], providerName: providerName || undefined, providerContact: providerContact || undefined, quantity: letter === "S" ? Number(quantity) || 1 : undefined, ...(letter === "P" ? { padType: padType as "Pad" | "Runway" } : {}), ...(letter === "A" ? { altitude, los: los as "VLOS" | "BVLOS", notam: notam?.toLowerCase() === "yes", zone: zone.toLowerCase() } : {}) });
    }
  });
  if (!rows.length) errors.push("The file has no item rows.");
  return { errors, items, letters };
}

const BLANK = { letter: "E" as Letter, name: "", unit: "Day" as Unit, rate: "", providedBy: "Internal" as Item["providedBy"], providerName: "", providerContact: "", quantity: "1", padType: "Pad" as "Pad" | "Runway", altitude: "", los: "VLOS" as "VLOS" | "BVLOS", notam: false, zone: "", conflicts: [] as string[] };

function Items({ site }: { site: Site }) {
  const lab = LAB_TYPES.includes(site.type);
  const [f, setF] = useState(BLANK);
  const [errors, setErrors] = useState<string[]>([]);
  async function add() {
    const { letter, rate, quantity, padType, altitude, los, notam, zone, conflicts, ...rest } = f;
    if (!f.name.trim() || f.rate === "" || !(Number(rate) >= 0)) return setErrors(["Name and rate are required."]);
    const item = {
      ...rest, rate: Number(rate),
      ...(letter === "S" ? { quantity: Math.max(1, Number(quantity) || 1) } : {}),
      ...(letter === "P" ? { padType } : {}),
      ...(letter === "A" ? { altitude, los, notam, zone } : {}),
    };
    const r = await run("addItems", { code: site.code, items: [{ letter, item, conflicts }] });
    if (r.error) return setErrors([r.error]);
    setF(BLANK);
    setErrors([]);
  }

  async function importCsv(file: File) {
    const result = parseCsv(await file.text(), site);
    setErrors(result.errors);
    if (result.errors.length) return;
    const r = await run("addItems", { code: site.code, items: result.items.map((item, i) => ({ letter: result.letters[i], item })) });
    if (r.error) setErrors([r.error]);
  }

  return (
    <div className="space-y-3">
      <Table head={["Code", "Item", "Unit", "Rate", "Provided By", "Airspace zone", "Conflicts", ""]} empty="No item added." rows={sortItems(site.items).map((i) => [
        `${site.code}/${i.id}`, i.name, i.unit, money(i.rate), i.providedBy,
        i.id.startsWith("A") ? <ZoneSelect key="z" label={`Airspace zone of ${i.id}`} value={i.zone} onChange={async (zone) => setErrors([(await run("setZone", { code: site.code, id: i.id, zone })).error ?? ""].filter(Boolean))} /> : "",
        i.conflicts.join(", "),
        <button key="r" type="button" className={btn2} onClick={async () => setErrors([(await run("retireItem", { code: site.code, id: i.id })).error ?? ""].filter(Boolean))}>Retire</button>,
      ])} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Letter">
          <select className={input} value={f.letter} onChange={(e) => setF({ ...f, letter: e.target.value as Letter })}>
            {!lab && <><option value="P">P: Launch pads and runways</option><option value="A">A: Airspace</option></>}
            <option value="E">E: Equipment</option>
            <option value="S">S: Services</option>
          </select>
        </Field>
        <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Unit"><select className={input} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Rate (₹)"><input type="number" min="0" className={input} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
        <Field label="Provided By"><select className={input} value={f.providedBy} onChange={(e) => setF({ ...f, providedBy: e.target.value as Item["providedBy"] })}><option>Internal</option><option>Third Party</option></select></Field>
        {f.providedBy === "Third Party" && <>
          <Field label="Provider name"><input className={input} value={f.providerName} onChange={(e) => setF({ ...f, providerName: e.target.value })} /></Field>
          <Field label="Provider contact"><input className={input} value={f.providerContact} onChange={(e) => setF({ ...f, providerContact: e.target.value })} /></Field>
        </>}
        {f.letter === "S" && <Field label="Quantity"><input type="number" min="1" className={input} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>}
        {f.letter === "P" && <Field label="Type"><select className={input} value={f.padType} onChange={(e) => setF({ ...f, padType: e.target.value as "Pad" | "Runway" })}><option>Pad</option><option>Runway</option></select></Field>}
        {f.letter === "A" && <>
          <Field label="Altitude limit (m)"><input type="number" min="0" step="any" className={input} value={f.altitude} onChange={(e) => setF({ ...f, altitude: e.target.value })} /></Field>
          <Field label="Flight mode"><select className={input} value={f.los} onChange={(e) => setF({ ...f, los: e.target.value as "VLOS" | "BVLOS" })}><option>VLOS</option><option>BVLOS</option></select></Field>
          <Field label="Airspace zone"><ZoneSelect value={f.zone} onChange={(zone) => setF({ ...f, zone })} /></Field>
          <Field label="NOTAM required"><select className={input} value={f.notam ? "yes" : "no"} onChange={(e) => setF({ ...f, notam: e.target.value === "yes" })}><option value="no">No</option><option value="yes">Yes</option></select></Field>
        </>}
      </div>
      {site.items.length > 0 && (
        <fieldset className="text-sm">
          <legend className="font-semibold">Conflicts with</legend>
          <div className="flex flex-wrap gap-3">
            {sortItems(site.items).map((i) => (
              <label key={i.id} className="flex items-center gap-1">
                <input type="checkbox" checked={f.conflicts.includes(i.id)} onChange={(e) => setF({ ...f, conflicts: e.target.checked ? [...f.conflicts, i.id] : f.conflicts.filter((c) => c !== i.id) })} />
                {i.id} {i.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {errors.map((e) => <Notice key={e} tone="error">{e}</Notice>)}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} onClick={add}>Add Item</button>
        <button type="button" className={btn2} onClick={() => download("items-template.csv", `${HEAD}\r\nE,Item name,Day,1000,Internal,,,,,,,,\r\n`)}>Download CSV Template</button>
        <label className="text-sm font-semibold">Import CSV <input type="file" accept=".csv" className={fileInput} onChange={(e) => { const file = e.target.files?.[0]; if (file) importCsv(file); e.target.value = ""; }} /></label>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- guided form
const PARTS = ["Basic details", "Collaborator", "Site Authority and contacts", "Specifications", "Airspace", "Items", "Approval flow", "Photographs and documents", "Nearby services", "Review and publish"];

export default function SiteEditor({ code }: { code: string }) {
  const data = useData();
  const site = data.sites.find((s) => slug(s.code) === code);
  if (!site) return <p className="text-sm">This site is not listed.</p>;
  return <Editor key={site.code} site={site} />;
}

function Editor({ site }: { site: Site }) {
  const data = useData();
  const [part, setPart] = useState(0);
  // Only what has been typed and not yet saved; everything else comes from the database.
  const [edits, setEdits] = useState<Partial<Site>>({});
  const d: Site = { ...site, ...edits };
  const setD = (next: Site | ((current: Site) => Site)) =>
    setEdits((prev) => {
      const base = { ...site, ...prev };
      const value = typeof next === "function" ? next(base) : next;
      const changed = (Object.keys(value) as (keyof Site)[]).filter((k) => value[k] !== base[k]);
      return { ...prev, ...Object.fromEntries(changed.map((k) => [k, value[k]])) };
    });
  const [msg, setMsg] = useState<string | null>(null);
  const missing = missingParts(site);

  async function save(keys: (keyof Site)[]) {
    const r = await run("saveSite", { code: site.code, patch: Object.fromEntries(keys.map((k) => [k, d[k]])) });
    if (r.error) return setMsg(r.error);
    setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k as keyof Site))));
    setMsg("Draft saved.");
  }
  const text = (label: string, value: string | undefined, set: (v: string) => void) => (
    <Field key={label} label={label}><input className={input} value={value ?? ""} onChange={(e) => set(e.target.value)} /></Field>
  );
  const group = (key: "contacts" | "specs" | "airspace", fields: [string, string][]) =>
    fields.map(([k, label]) => text(label, (d[key] as Record<string, string>)[k], (v) => setD({ ...d, [key]: { ...d[key], [k]: v } })));
  // Measurements take a number only; the unit is in the label. Saved values come back with it ("120 m").
  const measure = (k: "weight" | "altitude" | "runwayLength" | "elevation", label: string) => (
    <Field key={k} label={label}><input type="number" min="0" step="any" className={input} value={d.specs[k] ? Number.parseFloat(d.specs[k]) || "" : ""} onChange={(e) => setD({ ...d, specs: { ...d.specs, [k]: e.target.value } })} /></Field>
  );
  const collab = d.collaborator ?? { name: "", logoApproved: false };
  const saveBtn = (keys: (keyof Site)[]) => <button type="button" className={`${btn} mt-3`} onClick={() => save(keys)}>Save Draft</button>;
  const grid = "grid gap-3 sm:grid-cols-2";
  const authorities = data.users.filter((u) => u.role === "authority" && u.active);

  return (
    <>
      <p className="text-sm">
        <strong>{siteLabel(site)}</strong>. {site.name}. Status: {site.status}. <Link href={`/sites/${slug(site.code)}`} target="_blank">Preview</Link>
      </p>
      <div className="flex flex-wrap gap-1">
        {PARTS.map((p, i) => (
          <button key={p} type="button" aria-current={part === i ? "step" : undefined} className={`${btn2} ${part === i ? "!bg-gov-blue !text-white" : ""}`} onClick={() => (setPart(i), setMsg(null))}>{i + 1}. {p}</button>
        ))}
      </div>
      <Card title={PARTS[part]}>
        {part === 0 && <>
          <div className={grid}>
            <Field label="Code"><input className={input} value={d.code} readOnly /></Field>
            <Field label="Site name"><input className={input} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /><NameHint name={d.name} onFix={(name) => setD({ ...d, name })} /></Field>
            {text("Location", d.location, (location) => setD({ ...d, location }))}
            {text("State", d.state, (state) => setD({ ...d, state }))}
            {text("Coordinates", d.coordinates, (coordinates) => setD({ ...d, coordinates }))}
            {text("Address", d.address, (address) => setD({ ...d, address }))}
          </div>
          {saveBtn(["name", "location", "state", "coordinates", "address"])}
        </>}
        {part === 1 && <>
          <div className={grid}>
            {text("Collaborator name", collab.name, (name) => setD({ ...d, collaborator: { ...collab, name } }))}
            <Field label="Logo" hint="Upload only with written approval. Do not upload a crest that contains the Ashoka emblem.">
              <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const logo = await readFile(file, 320); setD((p) => ({ ...p, collaborator: { ...(p.collaborator ?? { name: "", logoApproved: false }), logo } })); } }} />
              {collab.logo && <img src={collab.logo} alt="Collaborator logo" className="mt-2 h-12" />}
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={collab.logoApproved} onChange={(e) => setD({ ...d, collaborator: { ...collab, logoApproved: e.target.checked } })} /> Written approval received</label>
          </div>
          {saveBtn(["collaborator"])}
        </>}
        {part === 2 && <>
          <div className={grid}>
            <Field label="Organisation">
              <select className={input} value={d.authorityOrgId ?? ""} onChange={(e) => setD({ ...d, authorityOrgId: e.target.value || undefined, authorityUsers: e.target.value ? d.authorityUsers : [] })}>
                <option value="">To be updated</option>
                {data.orgs.filter((o) => o.kind === "authority").map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            {d.authorityOrgId ? <fieldset className="text-sm"><legend className="font-semibold">Named users</legend>
              {authorities.map((u) => (
                <label key={u.id} className="flex items-center gap-2"><input type="checkbox" checked={d.authorityUsers.includes(u.id)} onChange={(e) => setD({ ...d, authorityUsers: e.target.checked ? [...d.authorityUsers, u.id] : d.authorityUsers.filter((x) => x !== u.id) })} /> {u.name}</label>
              ))}
            </fieldset> : <div className="hidden sm:block" />}
            {group("contacts", [["person", "Contact person"], ["phone", "Phone"], ["email", "Email"], ["controlRoom", "Control room"]])}
          </div>
          {saveBtn(["authorityOrgId", "authorityUsers", "contacts"])}
        </>}
        {part === 3 && <>
          <div className={grid}>
            {group("specs", [["hours", "Operating hours"], ["days", "Operating days"]])}
            {!LAB_TYPES.includes(d.type) && <>
              {measure("weight", "Weight limit (kg)")}
              {measure("altitude", "Altitude limit (m)")}
              {measure("runwayLength", "Runway length (m)")}
              {group("specs", [["runwaySurface", "Runway surface"]])}
            </>}
            {measure("elevation", "Elevation (m)")}
            {group("specs", [["network", "Network coverage"]])}
          </div>
          {saveBtn(["specs"])}
        </>}
        {part === 4 && (LAB_TYPES.includes(d.type) ? <p className="text-sm">Not applicable to a laboratory.</p> : <>
          <div className={grid}>
            <Field label="Airspace zone"><ZoneSelect value={d.airspace.zone} onChange={(zone) => setD({ ...d, airspace: { ...d.airspace, zone } })} /></Field>
            {group("airspace", [["los", "VLOS or BVLOS"], ["notam", "NOTAM requirement"]])}
          </div>
          <p className="mt-2 text-sm text-muted">Flying areas and corridors are added as A items in part 6.</p>
          <div className="mt-3"><LocationMap sites={[site]} /></div>
          {saveBtn(["airspace"])}
        </>)}
        {part === 5 && <Items site={site} />}
        {part === 6 && <FlowEditor key={site.code} site={site} />}
        {part === 7 && <>
          <div className={grid}>
            <Field label="Photographs" hint={`${d.photos.length} added`}>
              <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const p = await readFile(file); if (p) setD((x) => ({ ...x, photos: [...x.photos, p] })); } }} />
            </Field>
            <Field label="Site map">
              <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const siteMap = await readFile(file); setD((x) => ({ ...x, siteMap })); } }} />
            </Field>
          </div>
          {saveBtn(["photos", "siteMap"])}
          <div className="mt-4 space-y-4"><SiteDocUploads code={site.code} /></div>
        </>}
        {part === 8 && <>
          <div className={grid}>
            {([["airport", "Nearest airport"], ["hospital", "Nearest hospital"], ["fire", "Fire station"]] as const).map(([k, label]) => (
              <Fragment key={k}>
                {text(label, d.nearby[k], (v) => setD({ ...d, nearby: { ...d.nearby, [k]: v } }))}
                <Field label={`${label}, distance (km)`}>
                  <input type="number" min="0" step="any" className={input} value={d.nearby[`${k}Km`] ?? ""} onChange={(e) => setD({ ...d, nearby: { ...d.nearby, [`${k}Km`]: e.target.value } })} />
                </Field>
              </Fragment>
            ))}
          </div>
          {saveBtn(["nearby"])}
        </>}
        {part === 9 && (
          <div className="space-y-3 text-sm">
            {missing.length ? <Notice tone="error">Missing: {missing.join(", ")}.</Notice> : <Notice>Parts required for publishing are complete.</Notice>}
            <Link href={`/sites/${slug(site.code)}`} target="_blank" className={btn2}>Preview</Link>{" "}
            <button type="button" className={btn} disabled={missing.length > 0 || site.status === "Published"} onClick={async () => setMsg((await run("setSiteStatus", { code: site.code, status: "Published" })).error ?? "Published.")}>{site.status === "Published" ? "Published" : "Publish"}</button>
            <Review site={site} onEdit={(p) => (setPart(p), setMsg(null))} />
          </div>
        )}
        {msg && <div className="mt-3"><Notice>{msg}</Notice></div>}
      </Card>
    </>
  );
}
