"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Booking } from "../data";
import { dayCount, flowFor, money, priceLine, siteLabel, slug, sortItems, unavailable } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, input } from "./common";

export default function Book() {
  const data = useData();
  const user = useUser()!;
  const router = useRouter();
  const param = useSearchParams().get("site");
  const sites = data.sites.filter((s) => s.status === "Published");
  const [code, setCode] = useState(() => sites.find((s) => slug(s.code) === param)?.code ?? sites[0]?.code);
  const [slot, setSlot] = useState({ from: "2027-01-15", to: "2027-01-15", start: "09:00", end: "17:00" });
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [systemIds, setSystems] = useState<string[]>([]);
  const [purpose, setPurpose] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const site = sites.find((s) => s.code === code);
  if (!site) return <p className="text-sm">No sites listed at present.</p>;
  const free = data.settings.internalItemsFree;
  const validSlot = slot.from && slot.to && `${slot.from}T${slot.start}` < `${slot.to}T${slot.end}`;
  const lines = sortItems(site.items).filter((i) => picked[i.id]).map((i) => priceLine(i, picked[i.id], slot, free));
  const total = lines.reduce((n, l) => n + l.amount, 0);
  const sop = data.docs.find((d) => d.tab === "Site SOPs" && d.siteCode === site.code)?.versions.at(-1);
  const mine = data.systems.filter((s) => s.orgId === user.orgId);

  function submit() {
    let ref = "";
    const now = new Date().toISOString();
    const err = change(
      (d) => {
        const s = d.sites.find((x) => x.code === code);
        if (!s || s.status !== "Published") throw new Error("This Test Site does not accept applications.");
        if (!lines.length) throw new Error("Select at least one item to continue.");
        if (!validSlot) throw new Error("The end of the slot must be after its start.");
        // All items are checked before any is reserved.
        for (const l of lines) {
          const why = unavailable(d, s, l.itemId, l.qty, slot);
          if (why) throw new Error(why);
        }
        const org = d.orgs.find((o) => o.id === user.orgId)!;
        d.serial += 1;
        ref = `${s.code.replace("-", "")}-${now.slice(2, 4)}${now.slice(5, 7)}-${String(d.serial).padStart(4, "0")}`;
        const booking: Booking = {
          ref, siteCode: s.code, orgId: org.id, userId: user.id, systemIds, ...slot, purpose,
          lines, total,
          flow: flowFor(s, lines.map((l) => l.itemId)),
          history: [{ step: "submitted", decision: "submitted", userId: user.id, role: "Applicant", at: now }],
          orgSnapshot: { name: org.name, pan: org.pan, gstin: org.gstin, address: org.address },
          safety: { at: now, sopVersion: sop?.version ?? null },
        };
        d.bookings.unshift(booking);
      },
      { user: user.name, action: `Submitted application for ${code}` },
    );
    if (err) setError(err);
    else router.push(`/app/bookings/${ref}`);
  }

  return (
    <div className="space-y-4">
      <Card title="Test Site and Slot">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <Field label="Test Site">
              <select className={input} value={code} onChange={(e) => (setCode(e.target.value), setPicked({}), setError(null))}>
                {sites.map((s) => (
                  <option key={s.code} value={s.code}>{siteLabel(s)} ({s.name})</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="From date"><input type="date" className={input} min="2026-12-22" value={slot.from} onChange={(e) => setSlot({ ...slot, from: e.target.value, to: e.target.value > slot.to ? e.target.value : slot.to })} /></Field>
          <Field label="To date"><input type="date" className={input} min={slot.from} value={slot.to} onChange={(e) => setSlot({ ...slot, to: e.target.value })} /></Field>
          <Field label="Start time"><input type="time" className={input} value={slot.start} onChange={(e) => setSlot({ ...slot, start: e.target.value })} /></Field>
          <Field label="End time"><input type="time" className={input} value={slot.end} onChange={(e) => setSlot({ ...slot, end: e.target.value })} /></Field>
        </div>
        {!validSlot && <Notice tone="error">The end of the slot must be after its start.</Notice>}
      </Card>

      <Card title="Items">
        {!site.ratesApproved && <p className="mb-2 text-sm font-semibold">Sample rates</p>}
        <Table
          head={["Select", "Item", "Unit", "Provided By", "Rate", "Payable now", "Quantity", "Availability"]}
          rows={sortItems(site.items).map((i) => {
            const why = validSlot ? unavailable(data, site, i.id, picked[i.id] || 1, slot) : null;
            return [
              <input key="c" type="checkbox" aria-label={`Select ${i.id} ${i.name}`} className="h-4 w-4" checked={Boolean(picked[i.id])} disabled={Boolean(why) && !picked[i.id]} onChange={(e) => (setError(null), setPicked({ ...picked, [i.id]: e.target.checked ? 1 : 0 }))} />,
              `${i.id} ${i.name}`,
              i.unit,
              i.providedBy,
              money(i.rate),
              money(i.providedBy === "Internal" && free ? 0 : i.rate),
              i.id[0] === "S" && (i.quantity ?? 1) > 1 ? (
                <input key="q" type="number" min={1} max={i.quantity} aria-label={`Quantity of ${i.name}`} className={`${input} w-20`} value={picked[i.id] || 1} disabled={!picked[i.id]} onChange={(e) => setPicked({ ...picked, [i.id]: Math.min(i.quantity ?? 1, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} />
              ) : "1",
              why ? <span key="a" className="text-xs font-semibold">Unavailable</span> : "Available",
            ];
          })}
        />
      </Card>

      {mine.length > 0 && (
        <Card title="Systems">
          <div className="flex flex-wrap gap-4 text-sm">
            {mine.map((s) => (
              <label key={s.id} className="flex items-center gap-2">
                <input type="checkbox" checked={systemIds.includes(s.id)} onChange={(e) => setSystems(e.target.checked ? [...systemIds, s.id] : systemIds.filter((x) => x !== s.id))} />
                {s.name} ({s.weightKg} kg)
              </label>
            ))}
          </div>
        </Card>
      )}

      <Card title="Summary">
        <Table
          head={["Item", "Provided By", "Quantity", "Units", "Amount"]}
          empty="No item selected."
          rows={lines.map((l) => [`${l.itemId} ${l.name}`, l.providedBy, l.qty, `${l.units} × ${l.unit}`, money(l.amount)])}
        />
        <p className="mt-3 text-base font-bold">Total, excluding taxes: {money(total)}</p>
        <p className="text-xs text-muted">{dayCount(slot)} day(s). A slot shorter than one day is charged as one day.</p>
        <div className="mt-3 space-y-3">
          <Field label="Purpose of testing"><textarea className={input} rows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              {sop ? "The safety guidelines and the SOP of this Test Site have been read and will be followed." : "The safety guidelines have been read and will be followed."}{" "}
              <Link href="/safety" target="_blank">Safety and SOPs</Link>
            </span>
          </label>
          {!lines.length && <Notice>Select at least one item to continue.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <button type="button" className={btn} disabled={!lines.length || !agreed || !validSlot} onClick={submit}>Submit Application</button>
        </div>
      </Card>
    </div>
  );
}
