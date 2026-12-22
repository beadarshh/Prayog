"use client";

import { useState } from "react";
import Link from "next/link";
import { day, siteLabel, slug } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, btn, btn2, input } from "./common";
import { DocUpload } from "./Admin";
import { useSiteSops } from "./Safety";

export default function MySites() {
  const data = useData();
  const user = useUser()!;
  const sops = useSiteSops();
  const mine = data.sites.filter((s) => s.authorityUsers.includes(user.id));
  const [code, setCode] = useState("");
  const [date, setDate] = useState("");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const site = mine.find((s) => s.code === code) ?? mine[0];
  if (!site) return <p className="text-sm">No Test Site is assigned to this user.</p>;
  const edit = (fn: (s: (typeof mine)[number]) => void, action: string) => change((d) => fn(d.sites.find((s) => s.code === site.code)!), { user: user.name, action });
  return (
    <>
      <Field label="Test Site"><select className={input} value={site.code} onChange={(e) => (setCode(e.target.value), setMsg(null))}>{mine.map((s) => <option key={s.code} value={s.code}>{siteLabel(s)}</option>)}</select></Field>
      <p className="text-sm"><Link href={`/sites/${slug(site.code)}`}>View the Test Site page</Link></p>
      <Card title="Blocked Dates">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Date"><input type="date" className={input} value={date} min="2026-12-22" onChange={(e) => setDate(e.target.value)} /></Field>
          <button type="button" className={btn} disabled={!date || site.blocked.includes(date)} onClick={() => edit((s) => void s.blocked.push(date), `Blocked ${date} at ${site.code}`)}>Block Date</button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {site.blocked.map((d) => <li key={d}><button type="button" className={btn2} onClick={() => edit((s) => void (s.blocked = s.blocked.filter((x) => x !== d)), `Unblocked ${d} at ${site.code}`)}>{day(d)}: Remove</button></li>)}
          {!site.blocked.length && <li className="text-muted">No date is blocked.</li>}
        </ul>
      </Card>
      <Card title="Site SOP"><DocUpload key={site.code} docs={sops.filter((d) => d.siteCode === site.code)} /></Card>
      <Card title="Approval Flow">
        <ol className="list-decimal pl-5 text-sm">{site.steps.map((s) => <li key={s.id}>{s.name} ({s.who})</li>)}</ol>
        <p className="mt-2 text-xs text-muted">The approval flow is set by the Super Admin.</p>
      </Card>
      <Card title="Proposed Change to Site Data">
        <Field label="Change"><textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <button type="button" className={`${btn} mt-2`} disabled={!text.trim()} onClick={() => { setMsg(change((d) => void d.proposals.unshift({ id: `p${Date.now()}`, siteCode: site.code, text: text.trim(), by: user.name, at: new Date().toISOString(), status: "Pending" }), { user: user.name, action: `Proposed change to ${site.code}`, value: text }) ?? "Sent to the Super Admin."); setText(""); }}>Send</button>
        {msg && <div className="mt-2"><Notice>{msg}</Notice></div>}
      </Card>
    </>
  );
}
