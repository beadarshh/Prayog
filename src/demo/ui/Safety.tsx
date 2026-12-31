"use client";

import { useState } from "react";
import type { DemoData, Doc, DocTab } from "../data";
import { near, siteLabel, today } from "../logic";
import { run, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, input, readFile, fileInput } from "./common";

const TABS: DocTab[] = ["Before the Test", "During the Test", "Emergency", "Laboratories and Special Ranges", "Site SOPs"];

export function DocTable({ docs }: { docs: Doc[] }) {
  const user = useUser();
  return (
    <Table
      head={["Title", "Version", "Date of issue", "Issuing authority", ""]}
      rows={docs.map((d) => {
        const v = [...d.versions].reverse().find((x) => !x.pending);
        const waiting = d.versions.filter((x) => x.pending);
        return [
          d.title,
          v?.version ?? "To be issued",
          v?.issued ?? "",
          v?.authority ?? "",
          <span key="a" className="flex flex-wrap items-center gap-2">
            {v?.data && (
              <>
                <a className={btn2} href={v.data} target="_blank" rel="noopener">View</a>
                <a className={btn2} href={`${v.data}?download=${encodeURIComponent(v.file)}`}>Download</a>
              </>
            )}
            {waiting.map((w) => (
              <span key={w.version} className="flex items-center gap-2 text-xs">
                Version {w.version} awaiting approval
                {user?.role === "superadmin" && <button type="button" className={btn2} onClick={() => run("approveDoc", { versionId: w.id! })}>Approve</button>}
              </span>
            ))}
          </span>,
        ];
      })}
    />
  );
}

// The two documents each Test Site has of its own.
const SITE_DOCS = { "Site Instructions": ["instructions", "Safety Instructions"], "Site SOPs": ["sop", "Site SOP"] } as const;
export type SiteDocTab = keyof typeof SITE_DOCS;

// A site's document of one kind, or an empty row for it where nothing is uploaded yet.
export const siteDoc = (data: DemoData, code: string, tab: SiteDocTab): Doc =>
  data.docs.find((d) => d.tab === tab && d.siteCode === code) ?? { id: `${SITE_DOCS[tab][0]}-${code}`, tab, title: `${code} ${SITE_DOCS[tab][1]}`, siteCode: code, versions: [] };

// One row per published Test Site, listed by site code.
export function useSiteDocs(tab: SiteDocTab): Doc[] {
  const data = useData();
  return data.sites.filter((s) => s.status === "Published").map((s) => siteDoc(data, s.code, tab));
}

// Upload form for common documents (Super Admin) and Site SOPs, site safety instructions
// (Super Admin or the Site Authority of the site).
export function DocUpload({ docs }: { docs: Doc[] }) {
  const [id, setId] = useState(docs[0]?.id ?? "");
  const [f, setF] = useState(() => ({ version: "", issued: today(), authority: "" }));
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const doc = docs.find((d) => d.id === id) ?? docs[0];
  async function upload() {
    if (!doc || !file || !f.version.trim() || !f.authority.trim()) return setMsg("Document, version, issuing authority and file are required.");
    const data = await readFile(file);
    if (!data) return setMsg("The file is too large. The limit is 3 MB.");
    const r = await run("uploadDoc", { docId: doc.id, siteCode: doc.siteCode, tab: doc.tab, title: doc.title, ...f, file: data });
    setMsg(r.error ?? r.value ?? "Uploaded.");
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Document"><select className={input} value={doc?.id} onChange={(e) => setId(e.target.value)}>{docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></Field>
        <Field label="Version"><input className={input} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} /></Field>
        <Field label="Date of issue"><input type="date" className={input} value={f.issued} onChange={(e) => setF({ ...f, issued: e.target.value })} /></Field>
        <Field label="Issuing authority"><input className={input} value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })} /></Field>
        <Field label="File (PDF)"><input type="file" accept=".pdf" className={fileInput} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      </div>
      {msg && <Notice>{msg}</Notice>}
      <button type="button" className={btn} onClick={upload}>Upload</button>
      {doc && doc.versions.length > 1 && <p className="text-sm text-muted">Earlier versions: {doc.versions.slice(0, -1).map((v) => `${v.version} (${v.issued})`).join(", ")}</p>}
    </div>
  );
}

// Both documents of one Test Site, each with its own upload.
export function SiteDocUploads({ code }: { code: string }) {
  const data = useData();
  return (Object.keys(SITE_DOCS) as SiteDocTab[]).map((tab) => {
    const doc = siteDoc(data, code, tab);
    return (
      <Card key={`${code}-${tab}`} title={SITE_DOCS[tab][1]}>
        <DocTable docs={[doc]} />
        <div className="mt-3"><DocUpload docs={[doc]} /></div>
      </Card>
    );
  });
}

export function SafetyDocs({ search = "" }: { search?: string }) {
  const data = useData();
  const sops = useSiteDocs("Site SOPs");
  const [tab, setTab] = useState<DocTab>("Before the Test");
  const shown = search ? "Site SOPs" : tab;
  const docs = shown === "Site SOPs" ? sops.filter((d) => d.siteCode!.toLowerCase().includes(search.toLowerCase().trim())) : data.docs.filter((d) => d.tab === shown);
  return (
    <div>
      <div role="tablist" aria-label="Document groups" className="mb-3 flex flex-wrap gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={shown === t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm font-semibold ${shown === t ? "border-b-4 border-gov-blue text-heading" : "text-muted"}`}>
            {t}
          </button>
        ))}
      </div>
      <DocTable docs={docs} />
    </div>
  );
}

export function EmergencyContacts() {
  const data = useData();
  const sites = data.sites.filter((s) => s.status === "Published");
  const [code, setCode] = useState("FTC-01");
  const s = sites.find((x) => x.code === code) ?? sites[0];
  return (
    <Card title="Emergency Contacts">
      <Field label="Test Site">
        <select className={input} value={s?.code} onChange={(e) => setCode(e.target.value)}>
          {sites.map((x) => (
            <option key={x.code} value={x.code}>{siteLabel(x)}</option>
          ))}
        </select>
      </Field>
      <dl className="mt-3 space-y-2 text-sm">
        <div><dt className="font-semibold">Site control room</dt><dd>{s?.contacts.controlRoom || "To be updated"}</dd></div>
        <div><dt className="font-semibold">Nearest hospital</dt><dd>{near(s?.nearby.hospital, s?.nearby.hospitalKm) || "To be updated"}</dd></div>
        <div><dt className="font-semibold">Fire station</dt><dd>{near(s?.nearby.fire, s?.nearby.fireKm) || "To be updated"}</dd></div>
      </dl>
    </Card>
  );
}
