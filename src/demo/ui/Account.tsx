/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { classForWeight, classLabel, DRONE_CATEGORIES } from "@/config/drone";
import type { Org } from "../data";
import { ROLE_NAMES, canAct, canSee, statusText, when } from "../logic";
import { run, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, input, readFile, fileInput } from "./common";
import { BookingTable } from "./Bookings";
import { changePassword } from "../server/actions";

export function Dashboard() {
  const data = useData();
  const user = useUser()!;
  const org = data.orgs.find((o) => o.id === user.orgId);
  const mine = data.bookings.filter((b) => canSee(user, b, data));
  const waiting = mine.filter((b) => canAct(user, b, data.sites.find((s) => s.code === b.siteCode)));
  return (
    <>
      <p className="text-base font-semibold">{user.name}{org ? `, ${org.name}` : ""}</p>
      {(user.role === "approver" || user.role === "authority") && (
        <Card title="Awaiting Action">
          <BookingTable bookings={waiting} data={data} empty="No application is awaiting action." />
        </Card>
      )}
      {(user.role === "admin") && (
        <Card title="Organisation Changes">
          <OrgChanges />
        </Card>
      )}
      <Card title={user.role === "applicant" ? "Applications" : "Bookings"}>
        <BookingTable bookings={mine.slice(0, 10)} data={data} />
      </Card>
      {user.role === "applicant" && (
        <Card title="Recent Updates">
          <ul className="space-y-1 text-sm">
            {mine
              .flatMap((b) => b.history.filter((e) => e.at && (e.decision === "approved" || e.decision === "declined")).map((e) => ({ b, e })))
              .sort((a, z) => Date.parse(z.e.at!) - Date.parse(a.e.at!))
              .slice(0, 5)
              .map(({ b, e }, i) => (
                <li key={i}>{when(e.at)}: {b.ref} step {e.decision} by {e.role}. {statusText(b)}.</li>
              ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function Password() {
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (f.next !== f.again) return setMsg({ tone: "error", text: "The two new passwords do not match." });
    setBusy(true);
    const r = await changePassword(f.current, f.next);
    setBusy(false);
    setMsg(r.error ? { tone: "error", text: r.error } : { tone: "info", text: r.value! });
    if (!r.error) setF({ current: "", next: "", again: "" });
  }
  return (
    <Card title="Password">
      <form onSubmit={save}>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["current", "Current password", "current-password"], ["next", "New password (at least 8 characters)", "new-password"], ["again", "New password again", "new-password"]] as const).map(([k, label, auto]) => (
            <Field key={k} label={label}>
              <input type="password" required autoComplete={auto} className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <button type="submit" disabled={busy} className={btn}>Change Password</button>
        </div>
      </form>
    </Card>
  );
}

export function Profile() {
  const user = useUser()!;
  const [f, setF] = useState({ name: user.name, designation: user.designation, mobile: user.mobile, email: user.email });
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  async function save() {
    const r = await run("updateProfile", f);
    setMsg(r.error ? { tone: "error", text: r.error } : { tone: "info", text: r.value ?? "Saved." });
  }
  return (
    <>
    <Card>
      <p className="mb-3 text-sm text-muted">Role: {ROLE_NAMES[user.role]}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["name", "designation", "mobile", "email"] as const).map((k) => (
          <Field key={k} label={{ name: "Name", designation: "Designation", mobile: "Mobile number", email: "Email" }[k]}>
            <input className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <button type="button" className={btn} onClick={save}>Save</button>
      </div>
    </Card>
    <Password />
    </>
  );
}

const ORG_FIELDS = [
  ["name", "Organisation name"], ["pan", "PAN"], ["gstin", "GSTIN"], ["address", "Registered address"], ["authorisedPerson", "Authorised person"],
  ["email", "Contact email"], ["phone", "Contact phone"], ["website", "Website"],
] as const;
const APPROVAL_FIELDS = ["name", "pan", "gstin"] as const;

export function Organisation() {
  const data = useData();
  const user = useUser()!;
  const org = data.orgs.find((o) => o.id === user.orgId);
  const [form, setForm] = useState<Org | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<{ name: string; data: string }[]>([]);
  if (!org) return <p className="text-sm">No organisation is linked to this user.</p>;
  const pending = data.orgChanges.filter((c) => c.orgId === org.id && c.status === "Pending");

  async function save() {
    const f = form!;
    const fields = Object.fromEntries(ORG_FIELDS.map(([k]) => [k, f[k]])) as Record<(typeof ORG_FIELDS)[number][0], string>;
    const r = await run("saveOrganisation", { fields, logo: f.logo?.startsWith("data:") ? f.logo : undefined, documents: files });
    setError(r.error ?? null);
    if (r.error) return;
    setForm(null);
    setFiles([]);
  }

  return (
    <Card
      actions={
        form ? null : <button type="button" className={btn} onClick={() => (setForm({ ...org }), setError(null))}>Edit</button>
      }
      title={org.name}
    >
      {pending.length > 0 && !form && <Notice>Change pending approval: {pending.map((c) => `${c.field.toUpperCase()} to ${c.value}`).join(", ")}</Notice>}
      {!form ? (
        <>
          {org.logo && <img src={org.logo} alt={`${org.name} logo`} className="my-3 h-16" />}
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            {ORG_FIELDS.map(([k, label]) => (
              <div key={k}><dt className="font-semibold">{label}</dt><dd>{org[k] || "To be updated"}</dd></div>
            ))}
            <div><dt className="font-semibold">Uploaded documents</dt><dd>{org.documents.join(", ") || "None"}</dd></div>
          </dl>
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {ORG_FIELDS.map(([k, label]) => (
              <Field key={k} label={label} hint={(APPROVAL_FIELDS as readonly string[]).includes(k) ? "A change needs approval" : undefined}>
                <input className={input} value={form[k]} onChange={(e) => setForm({ ...form, [k]: k === "pan" || k === "gstin" ? e.target.value.toUpperCase() : e.target.value })} />
              </Field>
            ))}
            <Field label="Organisation logo">
              <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const logo = await readFile(file, 320); setForm((p) => p && { ...p, logo }); } }} />
            </Field>
            <Field label="Upload document" hint={[...form.documents, ...files.map((x) => x.name)].join(", ")}>
              <input type="file" accept=".pdf,image/png,image/jpeg" className={fileInput} onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; const data = await readFile(file); if (data) setFiles((list) => [...list, { name: file.name, data }]); else setError("The file is too large. The limit is 3 MB."); }} />
            </Field>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-2">
            <button type="button" className={btn} onClick={save}>Save</button>
            <button type="button" className={btn2} onClick={() => (setForm(null), setError(null))}>Cancel</button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function OrgChanges() {
  const data = useData();
  const decide = (id: string, status: "Approved" | "Declined") => run("decideOrgChange", { id, status });
  return (
    <Table
      empty="No change is pending."
      head={["Organisation", "Field", "Current", "Requested", "By", ""]}
      rows={data.orgChanges.filter((c) => c.status === "Pending").map((c) => [
        data.orgs.find((o) => o.id === c.orgId)?.name ?? c.orgId, c.field.toUpperCase(), c.old, c.value, `${c.by}, ${when(c.at)}`,
        <span key="a" className="flex gap-2">
          <button type="button" className={btn2} onClick={() => decide(c.id, "Approved")}>Approve</button>
          <button type="button" className={btn2} onClick={() => decide(c.id, "Declined")}>Decline</button>
        </span>,
      ])}
    />
  );
}

const NO_ORG = { name: "", pan: "", gstin: "", address: "", authorisedPerson: "", email: "", phone: "", website: "" };

function NewAuthority() {
  const [f, setF] = useState(NO_ORG);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  async function add() {
    const r = await run("addOrganisation", { fields: f });
    setMsg(r.error ? { tone: "error", text: r.error } : { tone: "info", text: "Organisation added." });
    if (!r.error) setF(NO_ORG);
  }
  return (
    <Card title="New Site Authority Organisation">
      <div className="grid gap-3 sm:grid-cols-2">
        {ORG_FIELDS.map(([k, label]) => (
          <Field key={k} label={label}>
            <input className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: k === "pan" || k === "gstin" ? e.target.value.toUpperCase() : e.target.value })} />
          </Field>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <button type="button" className={btn} onClick={add}>Add Organisation</button>
      </div>
    </Card>
  );
}

export function Organisations() {
  const data = useData();
  const user = useUser()!;
  return (
    <>
      <Card title="Pending Changes"><OrgChanges /></Card>
      <Card title="Registered Organisations">
        <Table head={["Name", "Type", "PAN", "GSTIN", "Address", "Authorised person", "Contact", "Documents"]} rows={data.orgs.map((o) => [o.name, o.kind === "applicant" ? "Applicant" : "Site Authority", o.pan, o.gstin, o.address, o.authorisedPerson, `${o.email}, ${o.phone}`, o.documents.join(", ") || "None"])} />
      </Card>
      {user.role === "superadmin" && <NewAuthority />}
    </>
  );
}

export function Systems() {
  const data = useData();
  const user = useUser()!;
  const [f, setF] = useState({ name: "", category: "Rotorcraft", weight: "" });
  const kg = Number(f.weight);
  const mine = data.systems.filter((s) => s.orgId === user.orgId);
  async function add() {
    const r = await run("addSystem", { name: f.name, category: f.category, weightKg: kg });
    if (!r.error) setF({ ...f, name: "", weight: "" });
  }
  return (
    <>
      <Card title="Registered Systems">
        <Table head={["Name", "Category", "Take-off weight", "Class"]} rows={mine.map((s) => [s.name, s.category, `${s.weightKg} kg`, classLabel(classForWeight(s.weightKg))])} empty="No system added." />
      </Card>
      <Card title="New System">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name"><input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Category">
            <select className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {DRONE_CATEGORIES.map((c) => <option key={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Take-off weight (kg)" hint={kg > 0 ? `Class: ${classLabel(classForWeight(kg))}` : "The class is set from the weight."}>
            <input type="number" min="0" step="0.1" className={input} value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} />
          </Field>
        </div>
        <button type="button" className={`${btn} mt-3`} disabled={!f.name.trim() || !(kg > 0)} onClick={add}>Add System</button>
      </Card>
    </>
  );
}
