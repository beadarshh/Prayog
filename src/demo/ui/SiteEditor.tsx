/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FLOW_TEMPLATES, LAB_TYPES, SITE_TYPES, type Item, type Letter, type Site, type SiteType, type Unit } from "../data";
import { money, nextItemId, siteLabel, slug, sortItems } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, download, input, readFile, toCsv } from "./common";
import FlowEditor from "./FlowEditor";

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
  const user = useUser()!;
  const router = useRouter();
  const [f, setF] = useState({ type: "FTC" as SiteType, name: "", location: "", state: "", template: "Standard" });
  const [error, setError] = useState<string | null>(null);
  const n = data.siteCounters[f.type] + 1;
  const code = `${f.type}-${String(n).padStart(2, "0")}`;
  function create() {
    const err = change(
      (d) => {
        if (!f.name.trim() || !f.location.trim() || !f.state.trim()) throw new Error("Site name, location and State are required.");
        d.siteCounters[f.type] = n;
        d.sites.push({
          code, type: f.type, name: f.name.trim(), location: f.location.trim(), state: f.state.trim(), status: "Draft", authorityUsers: [], contacts: {}, specs: {}, airspace: {}, nearby: {}, photos: [],
          ratesApproved: false, items: [], itemCounters: { P: 0, A: 0, E: 0, S: 0 }, steps: structuredClone(FLOW_TEMPLATES[f.template]), blocked: [],
        });
      },
      { user: user.name, action: "Added site", value: code },
    );
    if (err) setError(err);
    else router.push(`/app/super-admin/sites/${slug(code)}`);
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

// ---------------------------------------------------------------- items
const HEAD = "letter,name,unit,rate,provided_by,provider_name,provider_contact,quantity";

function parseCsv(text: string, site: Site) {
  const rows = text.trim().split(/\r?\n/).slice(1);
  const errors: string[] = [];
  const items: Omit<Item, "id" | "conflicts">[] = [];
  const letters: Letter[] = [];
  rows.forEach((row, i) => {
    const [letter, name, unit, rate, by, providerName, providerContact, quantity] = (row.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
    const bad: string[] = [];
    if (!["P", "A", "E", "S"].includes(letter)) bad.push("letter must be P, A, E or S");
    else if (LAB_TYPES.includes(site.type) && (letter === "P" || letter === "A")) bad.push("laboratories take E and S items only");
    if (!name) bad.push("name is required");
    if (!UNITS.includes(unit as Unit)) bad.push(`unit must be one of ${UNITS.join(", ")}`);
    if (!rate || !(Number(rate) >= 0)) bad.push("rate must be a number");
    if (by !== "Internal" && by !== "Third Party") bad.push("provided_by must be Internal or Third Party");
    if (bad.length) errors.push(`Row ${i + 2}: ${bad.join("; ")}.`);
    else {
      letters.push(letter as Letter);
      items.push({ name, unit: unit as Unit, rate: Number(rate), providedBy: by as Item["providedBy"], providerName: providerName || undefined, providerContact: providerContact || undefined, quantity: letter === "S" ? Number(quantity) || 1 : undefined });
    }
  });
  if (!rows.length) errors.push("The file has no item rows.");
  return { errors, items, letters };
}

function addItem(site: Site, letter: Letter, item: Omit<Item, "id" | "conflicts">, conflicts: string[] = []) {
  const id = nextItemId(site, letter);
  site.itemCounters[letter] += 1;
  site.items.push({ ...item, id, conflicts });
}

const BLANK = { letter: "E" as Letter, name: "", unit: "Day" as Unit, rate: "", providedBy: "Internal" as Item["providedBy"], providerName: "", providerContact: "", quantity: "1", padType: "Pad" as "Pad" | "Runway", altitude: "", los: "VLOS" as "VLOS" | "BVLOS", zone: "", notam: false, conflicts: [] as string[] };

function Items({ site }: { site: Site }) {
  const user = useUser()!;
  const lab = LAB_TYPES.includes(site.type);
  const [f, setF] = useState(BLANK);
  const [errors, setErrors] = useState<string[]>([]);
  const edit = (fn: (s: Site) => void, action: string) => change((d) => fn(d.sites.find((s) => s.code === site.code)!), { user: user.name, action });

  function add() {
    const { letter, rate, quantity, padType, altitude, los, zone, notam, conflicts, ...rest } = f;
    if (!f.name.trim() || f.rate === "" || !(Number(rate) >= 0)) return setErrors(["Name and rate are required."]);
    edit((s) => addItem(s, letter, {
      ...rest, rate: Number(rate),
      ...(letter === "S" ? { quantity: Math.max(1, Number(quantity) || 1) } : {}),
      ...(letter === "P" ? { padType } : {}),
      ...(letter === "A" ? { altitude, los, zone, notam } : {}),
    }, conflicts), `Added item to ${site.code}`);
    setF(BLANK);
    setErrors([]);
  }

  async function importCsv(file: File) {
    const result = parseCsv(await file.text(), site);
    setErrors(result.errors);
    if (!result.errors.length) edit((s) => result.items.forEach((it, i) => addItem(s, result.letters[i], it)), `Imported items to ${site.code}`);
  }

  return (
    <div className="space-y-3">
      <Table head={["Code", "Item", "Unit", "Rate", "Provided By", "Conflicts", ""]} empty="No item added." rows={sortItems(site.items).map((i) => [
        `${site.code}/${i.id}`, i.name, i.unit, money(i.rate), i.providedBy, i.conflicts.join(", "),
        <button key="r" type="button" className={btn2} onClick={() => edit((s) => { s.items = s.items.filter((x) => x.id !== i.id); s.items.forEach((x) => (x.conflicts = x.conflicts.filter((c) => c !== i.id))); }, `Retired item ${site.code}/${i.id}`)}>Retire</button>,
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
          <Field label="Altitude limit"><input className={input} value={f.altitude} onChange={(e) => setF({ ...f, altitude: e.target.value })} /></Field>
          <Field label="Flight mode"><select className={input} value={f.los} onChange={(e) => setF({ ...f, los: e.target.value as "VLOS" | "BVLOS" })}><option>VLOS</option><option>BVLOS</option></select></Field>
          <Field label="Airspace zone"><input className={input} value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })} /></Field>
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
        <button type="button" className={btn2} onClick={() => download("items-template.csv", `${HEAD}\r\nE,Item name,Day,1000,Internal,,,\r\n`)}>Download CSV Template</button>
        <label className="text-sm font-semibold">Import CSV <input type="file" accept=".csv" className="text-xs" onChange={(e) => { const file = e.target.files?.[0]; if (file) importCsv(file); e.target.value = ""; }} /></label>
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
  const user = useUser()!;
  const [part, setPart] = useState(0);
  const [d, setD] = useState<Site>(() => structuredClone(site));
  const [msg, setMsg] = useState<string | null>(null);
  const missing = missingParts(site);

  function save(keys: (keyof Site)[]) {
    const err = change(
      (data) => {
        const s = data.sites.find((x) => x.code === site.code)!;
        for (const k of keys) Object.assign(s, { [k]: d[k] });
      },
      { user: user.name, action: `${PARTS[part]} of ${site.code}` },
    );
    setMsg(err ?? "Draft saved.");
  }
  const text = (label: string, value: string | undefined, set: (v: string) => void) => (
    <Field key={label} label={label}><input className={input} value={value ?? ""} onChange={(e) => set(e.target.value)} /></Field>
  );
  const group = (key: "contacts" | "specs" | "airspace" | "nearby", fields: [string, string][]) =>
    fields.map(([k, label]) => text(label, (d[key] as Record<string, string>)[k], (v) => setD({ ...d, [key]: { ...d[key], [k]: v } })));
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
              <input type="file" accept="image/png,image/jpeg,image/webp" className="text-xs" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const logo = await readFile(file, 320); setD((p) => ({ ...p, collaborator: { ...(p.collaborator ?? { name: "", logoApproved: false }), logo } })); } }} />
              {collab.logo && <img src={collab.logo} alt="Collaborator logo" className="mt-2 h-12" />}
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={collab.logoApproved} onChange={(e) => setD({ ...d, collaborator: { ...collab, logoApproved: e.target.checked } })} /> Written approval received</label>
          </div>
          {saveBtn(["collaborator"])}
        </>}
        {part === 2 && <>
          <div className={grid}>
            <Field label="Organisation">
              <select className={input} value={d.authorityOrgId ?? ""} onChange={(e) => setD({ ...d, authorityOrgId: e.target.value || undefined })}>
                <option value="">To be updated</option>
                {data.orgs.filter((o) => o.kind === "authority").map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <fieldset className="text-sm"><legend className="font-semibold">Named users</legend>
              {authorities.map((u) => (
                <label key={u.id} className="flex items-center gap-2"><input type="checkbox" checked={d.authorityUsers.includes(u.id)} onChange={(e) => setD({ ...d, authorityUsers: e.target.checked ? [...d.authorityUsers, u.id] : d.authorityUsers.filter((x) => x !== u.id) })} /> {u.name}</label>
              ))}
            </fieldset>
            {group("contacts", [["person", "Contact person"], ["phone", "Phone"], ["email", "Email"], ["controlRoom", "Control room"]])}
          </div>
          {saveBtn(["authorityOrgId", "authorityUsers", "contacts"])}
        </>}
        {part === 3 && <>
          <div className={grid}>{group("specs", [["hours", "Operating hours"], ["days", "Operating days"], ...(LAB_TYPES.includes(d.type) ? [] : ([["weight", "Weight limit"], ["altitude", "Altitude limit"], ["runwayLength", "Runway length"], ["runwaySurface", "Runway surface"]] as [string, string][])), ["elevation", "Elevation"], ["network", "Network coverage"]])}</div>
          {saveBtn(["specs"])}
        </>}
        {part === 4 && (LAB_TYPES.includes(d.type) ? <p className="text-sm">Not applicable to a laboratory.</p> : <>
          <div className={grid}>{group("airspace", [["zone", "Airspace zone"], ["los", "VLOS or BVLOS"], ["notam", "NOTAM requirement"]])}</div>
          <p className="mt-2 text-sm text-muted">Flying areas and corridors are added as A items in part 6. Site boundary: Map not available.</p>
          {saveBtn(["airspace"])}
        </>)}
        {part === 5 && <Items site={site} />}
        {part === 6 && <FlowEditor key={site.code} site={site} />}
        {part === 7 && <>
          <div className={grid}>
            <Field label="Photographs" hint={`${d.photos.length} added`}>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="text-xs" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const p = await readFile(file); if (p) setD((x) => ({ ...x, photos: [...x.photos, p] })); } }} />
            </Field>
            <Field label="Site map">
              <input type="file" accept="image/png,image/jpeg,image/webp" className="text-xs" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const siteMap = await readFile(file); setD((x) => ({ ...x, siteMap })); } }} />
            </Field>
          </div>
          <p className="mt-2 text-sm"><Link href="/app/super-admin/safety">Upload the SOP and safety instructions</Link></p>
          {saveBtn(["photos", "siteMap"])}
        </>}
        {part === 8 && <>
          <div className={grid}>{group("nearby", [["airport", "Nearest airport and distance"], ["hospital", "Nearest hospital and distance"], ["fire", "Fire station and distance"]])}</div>
          {saveBtn(["nearby"])}
        </>}
        {part === 9 && (
          <div className="space-y-3 text-sm">
            {missing.length ? <Notice tone="error">Missing: {missing.join(", ")}.</Notice> : <Notice>Parts required for publishing are complete.</Notice>}
            <Link href={`/sites/${slug(site.code)}`} target="_blank" className={btn2}>Preview</Link>{" "}
            <button type="button" className={btn} disabled={missing.length > 0 || site.status === "Published"} onClick={() => setMsg(change((x) => void (x.sites.find((s) => s.code === site.code)!.status = "Published"), { user: user.name, action: "Published site", value: site.code }) ?? "Published.")}>Publish</button>
          </div>
        )}
        {msg && <div className="mt-3"><Notice>{msg}</Notice></div>}
      </Card>
    </>
  );
}
