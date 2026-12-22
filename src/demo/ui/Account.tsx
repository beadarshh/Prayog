/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { classForWeight, classLabel, DRONE_CATEGORIES } from "@/config/drone";
import type { Org, OrgChange } from "../data";
import { GSTIN_RE, PAN_RE, ROLE_NAMES, canAct, canSee, statusText, when } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, input, readFile } from "./common";
import { BookingTable } from "./Bookings";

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

export function Profile() {
  const user = useUser()!;
  const [f, setF] = useState({ name: user.name, designation: user.designation, mobile: user.mobile, email: user.email });
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  function save() {
    const err = change(
      (d) => {
        if (!f.name.trim()) throw new Error("Name is required.");
        if (!/^\d{10}$/.test(f.mobile)) throw new Error("Mobile number must have 10 digits.");
        if (!/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Enter a valid email address.");
        Object.assign(d.users.find((u) => u.id === user.id)!, f);
      },
      { user: user.name, action: "Updated My Profile", old: `${user.name}, ${user.mobile}`, value: `${f.name}, ${f.mobile}` },
    );
    setMsg(err ? { tone: "error", text: err } : { tone: "info", text: "Saved." });
  }
  return (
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
  if (!org) return <p className="text-sm">No organisation is linked to this user.</p>;
  const pending = data.orgChanges.filter((c) => c.orgId === org.id && c.status === "Pending");

  function save() {
    const f = form!;
    const err = change(
      (d) => {
        const o = d.orgs.find((x) => x.id === user.orgId)!;
        if (!f.name.trim() || !f.address.trim() || !f.authorisedPerson.trim()) throw new Error("Name, address and authorised person are required.");
        if (!PAN_RE.test(f.pan)) throw new Error("PAN must be 10 characters, for example AABCS2345B.");
        if (f.gstin && !GSTIN_RE.test(f.gstin)) throw new Error("GSTIN must be 15 characters, for example 29AABCS2345B1Z9.");
        if (!/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Enter a valid contact email.");
        if (!/^\d{10}$/.test(f.phone)) throw new Error("Contact phone must have 10 digits.");
        const now = new Date().toISOString();
        for (const [k, label] of ORG_FIELDS) {
          if (f[k] === o[k]) continue;
          d.log.unshift({ at: now, user: user.name, action: `${label} of ${o.name}`, old: o[k], value: f[k] });
          if ((APPROVAL_FIELDS as readonly string[]).includes(k)) {
            const field = k as OrgChange["field"];
            d.orgChanges = d.orgChanges.filter((c) => !(c.orgId === o.id && c.field === field && c.status === "Pending"));
            d.orgChanges.unshift({ id: `c${Date.now()}-${k}`, orgId: o.id, field, old: o[k], value: f[k], by: user.name, at: now, status: "Pending" });
          } else o[k] = f[k];
        }
        o.logo = f.logo;
        o.documents = f.documents;
      },
    );
    setError(err);
    if (!err) setForm(null);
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
              <input type="file" accept="image/png,image/jpeg,image/webp" className="text-xs" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const logo = await readFile(file, 320); setForm((p) => p && { ...p, logo }); } }} />
            </Field>
            <Field label="Upload document" hint={form.documents.join(", ")}>
              <input type="file" className="text-xs" onChange={(e) => { const file = e.target.files?.[0]; if (file) setForm({ ...form, documents: [...form.documents, file.name] }); }} />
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
  const user = useUser()!;
  function decide(id: string, status: "Approved" | "Declined") {
    change(
      (d) => {
        const c = d.orgChanges.find((x) => x.id === id)!;
        c.status = status;
        if (status === "Approved") d.orgs.find((o) => o.id === c.orgId)![c.field] = c.value;
      },
      { user: user.name, action: `${status} organisation change` },
    );
  }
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

export function Organisations() {
  const data = useData();
  return (
    <>
      <Card title="Pending Changes"><OrgChanges /></Card>
      <Card title="Registered Organisations">
        <Table head={["Name", "Type", "PAN", "GSTIN", "Address", "Authorised person", "Contact", "Documents"]} rows={data.orgs.map((o) => [o.name, o.kind === "applicant" ? "Applicant" : "Site Authority", o.pan, o.gstin, o.address, o.authorisedPerson, `${o.email}, ${o.phone}`, o.documents.join(", ") || "None"])} />
      </Card>
    </>
  );
}

export function Systems() {
  const data = useData();
  const user = useUser()!;
  const [f, setF] = useState({ name: "", category: "Rotorcraft", weight: "" });
  const kg = Number(f.weight);
  const mine = data.systems.filter((s) => s.orgId === user.orgId);
  function add() {
    change((d) => void d.systems.push({ id: `d${Date.now()}`, orgId: user.orgId!, name: f.name.trim(), category: f.category, weightKg: kg }), { user: user.name, action: "Added system", value: f.name });
    setF({ ...f, name: "", weight: "" });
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
