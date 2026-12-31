"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SITE_TYPES, type SiteType } from "../data";
import { siteLabel, slug } from "../logic";
import { useData, useUser } from "../store";
import { Dash, Page } from "./Frame";
import LocationMap from "./LocationMap";
import { Field, btn, input } from "./common";

export function SiteList({ initialType = "" }: { initialType?: string }) {
  const data = useData();
  const [type, setType] = useState(initialType);
  const [q, setQ] = useState("");
  const [pad, setPad] = useState("");
  const sites = data.sites.filter(
    (s) => (s.status === "Published" || s.status === "Suspended") && (!type || s.type === type) && (!pad || s.items.some((i) => i.padType === pad)) && `${siteLabel(s)} ${s.name}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Site Type">
          <select className={input} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {(Object.keys(SITE_TYPES) as SiteType[]).map((t) => (
              <option key={t} value={t}>{SITE_TYPES[t]}</option>
            ))}
          </select>
        </Field>
        <Field label="Launch Facility">
          <select className={input} value={pad} onChange={(e) => setPad(e.target.value)}>
            <option value="">Any</option>
            <option value="Pad">With a launch pad</option>
            <option value="Runway">With a runway</option>
          </select>
        </Field>
        <Field label="Search">
          <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, name or State" />
        </Field>
      </div>
      {!sites.length && <p className="text-sm text-muted">No sites listed at present.</p>}
      {sites.length > 0 && <LocationMap sites={sites} openOnClick />}
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sites.map((s) => (
          <li key={s.code} className="flex flex-col rounded border border-line bg-surface-raised p-4">
            <p className="text-xs font-semibold text-link">{SITE_TYPES[s.type]}</p>
            <h2 className="mt-1 text-lg font-bold text-heading">{siteLabel(s)}</h2>
            <p className="text-sm">{s.name}{s.sample ? " (sample data)" : ""}</p>
            {s.status === "Suspended" && <p className="mt-1 text-sm font-semibold">Suspended. Applications are not accepted.</p>}
            <p className="mt-3 flex-1 text-sm text-muted">{data.settings.internalItemsFree ? "Internal items free. Third Party items charged." : "All items charged at the listed rates."}</p>
            <Link href={`/sites/${slug(s.code)}`} target="_blank" rel="noopener" className={`${btn} mt-3 self-start`}>View Test Site</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Filtered() {
  const type = useSearchParams().get("type") ?? "";
  return <SiteList key={type} initialType={type} />;
}

export default function Sites({ children }: { children?: React.ReactNode }) {
  const user = useUser();
  const Wrap = user ? Dash : Page;
  return <Wrap title="Test Sites">{children ?? <Filtered />}</Wrap>;
}
