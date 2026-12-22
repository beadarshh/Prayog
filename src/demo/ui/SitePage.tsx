/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE_TYPES, LAB_TYPES, type Site } from "../data";
import { day, money, siteLabel, slug, sortItems, unavailable } from "../logic";
import { useData, useReady, useUser } from "../store";
import Frame from "./Frame";
import { Card, Table, btn, btn2 } from "./common";
import { DocTable, useSiteSops } from "./Safety";

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TODAY = "2026-12-22";

const Facts = ({ list }: { list: [string, string | undefined][] }) => (
  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {list.map(([k, v]) => (
      <div key={k}>
        <dt className="font-semibold">{k}</dt>
        <dd className={v ? "" : "text-muted"}>{v || "To be updated"}</dd>
      </div>
    ))}
  </dl>
);

function Calendar({ site }: { site: Site }) {
  const data = useData();
  const [from, setFrom] = useState(TODAY);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className={btn2} disabled={from <= TODAY} onClick={() => setFrom(addDays(from, -14))}>Previous</button>
        <button type="button" className={btn2} onClick={() => setFrom(addDays(from, 14))}>Next</button>
        <span>{day(days[0])} to {day(days[13])}. F: free. R: reserved.</span>
      </div>
      <div className="overflow-x-auto">
        <table className="border-collapse text-center text-xs">
          <thead>
            <tr>
              <th className="border border-line px-2 py-1 text-left">Item</th>
              {days.map((d) => (
                <th key={d} className="border border-line px-1.5 py-1">{d.slice(8)}/{d.slice(5, 7)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortItems(site.items).map((i) => (
              <tr key={i.id}>
                <th className="whitespace-nowrap border border-line px-2 py-1 text-left font-normal">{i.id} {i.name}</th>
                {days.map((d) => {
                  const busy = unavailable(data, site, i.id, 1, { from: d, to: d, start: "00:00", end: "23:59" });
                  return (
                    <td key={d} className={`border border-line px-1.5 py-1 ${busy ? "bg-gov-navy font-bold text-white" : ""}`}>{busy ? "R" : "F"}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function SitePage({ code }: { code: string }) {
  const data = useData();
  const user = useUser();
  const ready = useReady();
  const sops = useSiteSops();
  const site = data.sites.find((s) => slug(s.code) === code);
  const preview = user?.role === "superadmin";
  if (!site || (!preview && (site.status === "Draft" || site.status === "Closed")))
    return (
      <Frame>
        <p className="content-container px-4 py-10">{ready ? "This Test Site is not listed." : "Loading"}</p>
      </Frame>
    );
  const lab = LAB_TYPES.includes(site.type);
  const sop = data.docs.find((d) => d.tab === "Site SOPs" && d.siteCode === site.code) ?? sops.find((d) => d.siteCode === site.code);
  const airItems = site.items.filter((i) => i.id[0] === "A");
  const thirdPartyVisible = user && (["admin", "superadmin"].includes(user.role) || site.authorityUsers.includes(user.id));
  return (
    <Frame collaborator={site.collaborator}>
      <div className="content-container space-y-6 px-4 py-6">
        {site.status !== "Published" && (
          <p role="status" className="rounded border-2 border-t23-yellow p-3 text-sm font-semibold">
            {site.status === "Suspended" ? "This Test Site is suspended. Applications are not accepted." : `Preview of a ${site.status.toLowerCase()} site. It is not visible to the public.`}
          </p>
        )}
        <div>
          {site.collaborator?.name && <p className="text-sm">In collaboration with <strong>{site.collaborator.name}</strong></p>}
          <h1 className="text-2xl font-bold text-heading">{siteLabel(site)}</h1>
          <p className="text-base">{site.name}</p>
          <p className="text-sm text-muted">{SITE_TYPES[site.type]}{site.sample ? ". Sample data." : ""}</p>
        </div>

        <Card title="Photographs and Site Map">
          {site.photos.length ? (
            <div className="flex flex-wrap gap-3">{site.photos.map((p, i) => <img key={i} src={p} alt={`${site.name} photograph ${i + 1}`} className="h-40 rounded" />)}</div>
          ) : (
            <p className="text-sm text-muted">Photographs: To be updated</p>
          )}
          {site.siteMap ? <img src={site.siteMap} alt={`${site.name} site map`} className="mt-3 max-h-96 rounded" /> : <p className="mt-3 flex h-32 items-center justify-center rounded bg-surface-alt text-sm text-muted">Map not available</p>}
        </Card>

        <Card title="Specifications">
          <Facts
            list={[
              ["Operating hours", site.specs.hours],
              ["Operating days", site.specs.days],
              ...(lab ? [] : ([["Weight limit", site.specs.weight], ["Altitude limit", site.specs.altitude], ["Runway length", site.specs.runwayLength], ["Runway surface", site.specs.runwaySurface], ["Airspace zone", site.airspace.zone], ["VLOS or BVLOS", site.airspace.los], ["NOTAM requirement", site.airspace.notam]] as [string, string | undefined][])),
              ["Elevation", site.specs.elevation],
              ["Network coverage", site.specs.network],
            ]}
          />
          {!lab && airItems.length > 0 && (
            <div className="mt-4">
              <Table head={["Airspace item", "Altitude limit", "Flight mode", "Zone", "NOTAM"]} rows={airItems.map((i) => [`${i.id} ${i.name}`, i.altitude || "To be updated", i.los || "To be updated", i.zone || "To be updated", i.notam ? "Required" : "Not required"])} />
            </div>
          )}
        </Card>

        <Card title="Items and Rates">
          {!site.ratesApproved && <p className="mb-2 text-sm font-semibold">Sample rates</p>}
          <Table
            head={["Code", "Item", "Unit", "Provided By", "Rate", "Payable now", ...(thirdPartyVisible ? ["Provider"] : [])]}
            empty="To be updated"
            rows={sortItems(site.items).map((i) => [
              `${site.code}/${i.id}`,
              `${i.name}${i.padType ? ` (${i.padType})` : ""}`,
              i.unit,
              i.providedBy,
              money(i.rate),
              money(i.providedBy === "Internal" && data.settings.internalItemsFree ? 0 : i.rate),
              ...(thirdPartyVisible ? [i.providedBy === "Third Party" ? `${i.providerName}, ${i.providerContact}` : ""] : []),
            ])}
          />
        </Card>

        <Card title="Slot Calendar">
          <Calendar site={site} />
        </Card>

        <Card title="Approval Steps">
          <ol className="list-decimal pl-5 text-sm">
            {site.steps.map((s) => (
              <li key={s.id}>{s.name} ({s.who}){s.condition === "notam" ? ", only when an item needing a NOTAM is selected" : ""}</li>
            ))}
          </ol>
        </Card>

        <Card title="Safety Instructions and Site SOP">
          {sop && <DocTable docs={[sop]} />}
          <p className="mt-2 text-sm"><Link href="/safety">Safety Guidelines and SOPs</Link></p>
        </Card>

        <Card title="Contacts and Nearby Services">
          <Facts
            list={[
              ["Site contact", [site.contacts.person, site.contacts.phone, site.contacts.email].filter(Boolean).join(", ")],
              ["Site Authority", data.orgs.find((o) => o.id === site.authorityOrgId)?.name],
              ["Nearest airport", site.nearby.airport],
              ["Nearest hospital", site.nearby.hospital],
            ]}
          />
        </Card>

        {site.status === "Published" && <Link href={`/app/book?site=${slug(site.code)}`} className={btn}>Apply for Booking</Link>}
      </div>
    </Frame>
  );
}
