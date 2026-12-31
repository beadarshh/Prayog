/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE_TYPES, LAB_TYPES, type Site } from "../data";
import { addDays, day, money, near, siteLabel, slug, sortItems, today, unavailable } from "../logic";
import { useData, useReady, useUser } from "../store";
import Frame from "./Frame";
import LocationMap from "./LocationMap";
import { Card, Table, btn2, zoneText } from "./common";
import { DocTable, siteDoc } from "./Safety";

const Facts = ({ list, onDark = false }: { list: [string, string | undefined][]; onDark?: boolean }) => (
  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {list.map(([k, v]) => (
      <div key={k}>
        <dt className="font-semibold">{k}</dt>
        <dd className={v ? "" : onDark ? "opacity-70" : "text-muted"}>{v || "To be updated"}</dd>
      </div>
    ))}
  </dl>
);

// What a calendar cell can say. Blocked and closed days are only listed in the key when one is on screen.
const SLOT = {
  F: ["Free", ""],
  R: ["Reserved", "bg-gov-navy text-white"],
  B: ["Blocked by the Site Authority", "bg-surface-alt text-muted"],
  C: ["Closed, not an operating day", "bg-surface-alt text-muted"],
} as const;

const weekday = (d: string, length: "short" | "long") => new Intl.DateTimeFormat("en-GB", { weekday: length, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

// Operating days are "All days", "Monday to Friday" or a list such as "Monday, Wednesday". Nothing entered means every day.
function open(days: string | undefined, d: string) {
  const list = (days ?? "").trim().toLowerCase();
  if (!list || list === "all days") return true;
  const name = weekday(d, "long").toLowerCase();
  return list === "monday to friday" ? name !== "saturday" && name !== "sunday" : list.includes(name);
}

function Calendar({ site }: { site: Site }) {
  const data = useData();
  const [page, setPage] = useState(0);
  const from = addDays(today(), page * 14);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  const rows = sortItems(site.items).map((item) => ({
    item,
    cells: days.map((d): keyof typeof SLOT => {
      if (site.blocked.includes(d)) return "B";
      if (!open(site.specs.days, d)) return "C";
      return unavailable(data, site, item.id, 1, { from: d, to: d, start: "00:00", end: "23:59" }) ? "R" : "F";
    }),
  }));
  const keys = (Object.keys(SLOT) as (keyof typeof SLOT)[]).filter((k) => k === "F" || k === "R" || rows.some((r) => r.cells.includes(k)));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn2} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button type="button" className={btn2} onClick={() => setPage(page + 1)}>Next</button>
          <span className="font-semibold text-heading">{day(days[0])} to {day(days[13])}</span>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {keys.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <strong className={`inline-flex size-6 items-center justify-center rounded border border-line ${SLOT[k][1]}`}>{k}</strong>
              {SLOT[k][0]}
            </li>
          ))}
        </ul>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-sm">
          <thead>
            <tr>
              <th className="border border-line px-2 py-1.5 text-left">Item</th>
              {days.map((d) => (
                <th key={d} className="border border-line px-1 py-1.5">
                  <span className="block text-xs font-normal text-muted">{weekday(d, "short")}</span>
                  {d.slice(8)}/{d.slice(5, 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, cells }) => (
              <tr key={item.id}>
                <th className="whitespace-nowrap border border-line px-2 py-1.5 text-left font-normal">{item.id} {item.name}</th>
                {cells.map((k, n) => (
                  <td key={days[n]} title={SLOT[k][0]} className={`border border-line px-1 py-1.5 font-bold ${SLOT[k][1]}`}>{k}</td>
                ))}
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
  const site = data.sites.find((s) => slug(s.code) === code);
  const preview = user?.role === "superadmin";
  if (!site || (!preview && (site.status === "Draft" || site.status === "Closed")))
    return (
      <Frame>
        <p className="content-container px-4 py-10">{ready ? "This Test Site is not listed." : "Loading"}</p>
      </Frame>
    );
  const lab = LAB_TYPES.includes(site.type);
  const airItems = site.items.filter((i) => i.id[0] === "A");
  const thirdPartyVisible = user && (["admin", "superadmin"].includes(user.role) || site.authorityUsers.includes(user.id));
  const owner = data.orgs.find((o) => o.id === site.authorityOrgId)?.name;
  const nav = "py-3 text-white no-underline hover:underline";
  const section = "content-container space-y-6 px-4 py-10";
  const heading = "text-2xl font-bold text-ink";
  const book = (className: string) =>
    site.status !== "Published" ? null : !user ? (
      <Link href="/login" className={className}>Log in to book this Test Site</Link>
    ) : user.role === "applicant" ? (
      <Link href={`/app/book?site=${slug(site.code)}`} className={className}>Apply for Booking</Link>
    ) : null;
  const light = "inline-block rounded bg-white px-4 py-2 text-sm font-bold text-[#003366] no-underline shadow-md";
  // Each Test Site is a page of the portal, at /sites/<code>, under the shared header with its collaborator.
  return (
    <Frame collaborator={site.collaborator} menu={false}>
      <div className="bg-surface-raised text-ink">
      {site.collaborator?.name && (
        <p className="content-container px-4 py-2 text-sm">In collaboration with <strong>{site.collaborator.name}</strong></p>
      )}
      <nav aria-label="On this page" className="bg-gov-blue">
        <div className="page-container flex flex-wrap gap-x-8 px-4 text-sm font-semibold">
          <a href="#about" className={nav}>About</a>
          <a href="#map" className={nav}>Map</a>
          <a href="#facilities" className={nav}>Facilities</a>
          <a href="#contact" className={nav}>Contact</a>
        </div>
      </nav>

      <section
        id="top"
        className="bg-gov-navy bg-cover bg-center text-white"
        style={site.photos[0] ? { backgroundImage: `linear-gradient(rgba(0,0,0,.55), rgba(0,0,0,.55)), url("${site.photos[0]}")` } : undefined}
      >
        <div className="page-container px-4 py-6 md:py-8">
          <p className="text-xs font-semibold uppercase tracking-widest opacity-90">{site.state}</p>
          <h1 className="mt-1 max-w-3xl text-2xl font-bold leading-tight text-white md:text-3xl">{site.name}</h1>
          <p className="mt-1 max-w-2xl text-sm opacity-95">{SITE_TYPES[site.type]}, {siteLabel(site)}{site.sample ? ". Sample data." : ""}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {book(light)}
            <a href="#facilities" className="rounded border border-white/70 px-4 py-2 text-sm font-bold text-white no-underline hover:bg-white/10">View Specifications and Items</a>
          </div>
        </div>
      </section>

      <div>
        {site.status !== "Published" && (
          <p role="status" className="content-container mt-4 rounded border-2 border-t23-yellow p-3 text-sm font-semibold">
            {site.status === "Suspended" ? "This Test Site is suspended. Applications are not accepted." : `Preview of a ${site.status.toLowerCase()} site. It is not visible to the public.`}
          </p>
        )}

        <section id="about" className={section}>
          <h2 className={heading}>About the Test Site</h2>
          <Facts
            list={[
              ["Test Site", siteLabel(site)],
              ["Type", SITE_TYPES[site.type]],
              ["Site Authority", owner],
              ["In collaboration with", site.collaborator?.name],
              ["Operating hours", site.specs.hours],
              ["Operating days", site.specs.days],
            ]}
          />
        </section>

        <section id="map" className={`${section} scroll-mt-20`}>
          <h2 className={heading}>Photographs and Site Map</h2>
          {site.photos.length ? (
            <div className="flex flex-wrap gap-3">{site.photos.map((p, i) => <img key={i} src={p} alt={`${site.name} photograph ${i + 1}`} className="h-40 rounded" />)}</div>
          ) : (
            <p className="text-sm text-muted">Photographs: To be updated</p>
          )}
          {site.siteMap ? <img src={site.siteMap} alt={`${site.name} site map`} className="max-h-96 rounded" /> : null}
          <LocationMap sites={[site]} />
        </section>

        <section id="facilities" className="border-y border-line bg-surface-alt">
          <div className={section}>
            <h2 className={heading}>Facilities and rates</h2>
            <Card title="Specifications">
              <Facts
                list={[
                  ...(lab ? [] : ([["Weight limit", site.specs.weight], ["Altitude limit", site.specs.altitude], ["Runway length", site.specs.runwayLength], ["Runway surface", site.specs.runwaySurface], ["Airspace zone", zoneText(site.airspace.zone)], ["VLOS or BVLOS", site.airspace.los], ["NOTAM requirement", site.airspace.notam]] as [string, string | undefined][])),
                  ["Elevation", site.specs.elevation],
                  ["Network coverage", site.specs.network],
                ]}
              />
              {!lab && airItems.length > 0 && (
                <div className="mt-4">
                  <Table head={["Airspace item", "Altitude limit", "Flight mode", "Airspace zone", "NOTAM"]} rows={airItems.map((i) => [`${i.id} ${i.name}`, i.altitude || "To be updated", i.los || "To be updated", zoneText(i.zone) ?? "To be updated", i.notam ? "Required" : "Not required"])} />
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
              <DocTable docs={[siteDoc(data, site.code, "Site Instructions"), siteDoc(data, site.code, "Site SOPs")]} />
              <p className="mt-2 text-sm"><Link href="/safety">Safety Guidelines and SOPs</Link></p>
            </Card>
          </div>
        </section>

        <section id="contact" className="bg-gov-navy text-white">
          <div className={section}>
            <h2 className="text-2xl font-bold text-white">Contacts and Nearby Services</h2>
            <Facts
              list={[
                ["Site contact", [site.contacts.person, site.contacts.phone, site.contacts.email].filter(Boolean).join(", ")],
                ["Site Authority", owner],
                ["Nearest airport", near(site.nearby.airport, site.nearby.airportKm)],
                ["Nearest hospital", near(site.nearby.hospital, site.nearby.hospitalKm)],
              ]}
              onDark
            />
            {book(light)}
          </div>
        </section>
      </div>
      </div>
    </Frame>
  );
}
