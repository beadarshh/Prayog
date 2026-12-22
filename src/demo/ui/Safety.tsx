"use client";

import { useState } from "react";
import type { Doc, DocTab } from "../data";
import { siteLabel } from "../logic";
import { useData } from "../store";
import { Card, Field, Table, btn2, input } from "./common";

const TABS: DocTab[] = ["Before the Test", "During the Test", "Emergency", "Laboratories and Special Ranges", "Site SOPs"];

async function view(data: string) {
  const url = URL.createObjectURL(await (await fetch(data)).blob());
  window.open(url, "_blank", "noopener");
}

export function DocTable({ docs }: { docs: Doc[] }) {
  return (
    <Table
      head={["Title", "Version", "Date of issue", "Issuing authority", ""]}
      rows={docs.map((d) => {
        const v = d.versions.at(-1);
        return [
          d.title,
          v?.version ?? "To be issued",
          v?.issued ?? "",
          v?.authority ?? "",
          v?.data ? (
            <span className="flex gap-2">
              <button type="button" className={btn2} onClick={() => view(v.data!)}>View</button>
              <a className={btn2} href={v.data} download={v.file}>Download</a>
            </span>
          ) : v ? (
            <span className="text-muted">{v.file}</span>
          ) : (
            ""
          ),
        ];
      })}
    />
  );
}

// One SOP row per Test Site, listed by site code, filled from the uploaded document where there is one.
export function useSiteSops(): Doc[] {
  const data = useData();
  return data.sites
    .filter((s) => s.status === "Published")
    .map((s) => data.docs.find((d) => d.tab === "Site SOPs" && d.siteCode === s.code) ?? { id: `sop-${s.code}`, tab: "Site SOPs" as const, title: `${s.code} Site SOP`, siteCode: s.code, versions: [] });
}

export function SafetyDocs({ search = "" }: { search?: string }) {
  const data = useData();
  const sops = useSiteSops();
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
        <div><dt className="font-semibold">Nearest hospital</dt><dd>{s?.nearby.hospital || "To be updated"}</dd></div>
        <div><dt className="font-semibold">Fire station</dt><dd>{s?.nearby.fire || "To be updated"}</dd></div>
      </dl>
    </Card>
  );
}
