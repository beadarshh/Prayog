"use client";

import { useState } from "react";
import Link from "next/link";
import type { Booking, DemoData, Event } from "../data";
import { ROLE_NAMES, canAct, canSee, currentStep, day, isOverdue, money, siteLabel, statusOf, statusText, when } from "../logic";
import { change, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, input, readFile } from "./common";
import Tracker from "./Tracker";

export function BookingTable({ bookings, data, empty = "No bookings." }: { bookings: Booking[]; data: DemoData; empty?: string }) {
  return (
    <Table
      empty={empty}
      head={["Reference", "Test Site", "Organisation", "Date", "Amount", "Status"]}
      rows={bookings.map((b) => {
        const s = data.sites.find((x) => x.code === b.siteCode);
        return [
          <Link key="r" href={`/app/bookings/${b.ref}`} className="font-semibold">{b.ref}</Link>,
          s ? siteLabel(s) : b.siteCode,
          b.orgSnapshot.name,
          day(b.from),
          money(b.total),
          <span key="s">{statusText(b)}{isOverdue(b) ? " (Overdue)" : ""}</span>,
        ];
      })}
    />
  );
}

export function BookingList() {
  const data = useData();
  const user = useUser()!;
  const [filter, setFilter] = useState("");
  const list = data.bookings.filter((b) => canSee(user, b, data) && (!filter || statusOf(b) === filter));
  return (
    <Card>
      <div className="mb-3 max-w-xs">
        <Field label="Status">
          <select className={input} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All</option>
            {["Pending", "Confirmed", "Completed", "Declined", "Cancelled"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <BookingTable bookings={list} data={data} />
    </Card>
  );
}

export function BookingDetail({ reference }: { reference: string }) {
  const data = useData();
  const user = useUser()!;
  const [reason, setReason] = useState("");
  const [decisionRef, setDecisionRef] = useState("");
  const [file, setFile] = useState("");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const booking = data.bookings.find((b) => b.ref === reference);
  if (!booking || !canSee(user, booking, data)) return <p className="text-sm">This booking is not available.</p>;
  const site = data.sites.find((s) => s.code === booking.siteCode);
  const step = currentStep(booking);
  const status = statusOf(booking);
  const approver = canAct(user, booking, site);
  const isAuthority = user.role === "authority" && Boolean(site?.authorityUsers.includes(user.id));
  const isStaff = user.role === "admin" || user.role === "superadmin";
  const paid = booking.history.some((e) => e.decision === "paid");

  function act(event: Omit<Event, "at" | "userId">, action: string) {
    setError(
      change(
        (d) => {
          const b = d.bookings.find((x) => x.ref === reference)!;
          // The rules are checked again against the stored booking, in case it changed in another tab.
          if ((event.decision === "approved" || event.decision === "declined") && (currentStep(b)?.id !== event.step || !canAct(user, b, d.sites.find((s) => s.code === b.siteCode)))) throw new Error("This step is no longer open to this user.");
          if (["declined", "cancelled", "completed"].includes(statusOf(b).toLowerCase())) throw new Error("This booking is closed.");
          b.history.push({ ...event, userId: user.id, at: new Date().toISOString() });
        },
        { user: user.name, action: `${action} ${reference}`, value: event.remarks },
      ),
    );
    setReason("");
  }

  function decide(decision: "approved" | "declined") {
    if (!step) return;
    if (decision === "declined" && !reason.trim()) return setError("A reason is required to decline.");
    if (decision === "approved" && step.needsDoc && !file) return setError("A document is required for this step.");
    const extra = [decisionRef && `Reference ${decisionRef}`, file && `Document ${file}`].filter(Boolean).join(". ");
    act({ step: step.id, decision, role: step.who, remarks: decision === "declined" ? reason.trim() : extra }, decision === "approved" ? "Approved step of" : "Declined");
  }

  function reassign() {
    if (!assignee || !step) return;
    setError(
      change(
        (d) => {
          const b = d.bookings.find((x) => x.ref === reference)!;
          b.flow.find((s) => s.id === step.id)!.assignee = [assignee];
          b.history.push({ step: step.id, decision: "reassigned", userId: user.id, role: "Super Admin", at: new Date().toISOString(), remarks: d.users.find((u) => u.id === assignee)?.name });
        },
        { user: user.name, action: `Reassigned approver of ${reference}`, value: data.users.find((u) => u.id === assignee)?.name },
      ),
    );
  }

  const systems = data.systems.filter((s) => booking.systemIds.includes(s.id));
  const providers = booking.lines.filter((l) => l.providedBy === "Third Party").map((l) => ({ l, i: site?.items.find((x) => x.id === l.itemId) }));

  return (
    <div className="space-y-4">
      <p className="text-lg font-bold">
        {booking.ref} <span className="ml-2 rounded border border-line px-2 py-0.5 text-sm font-semibold">{statusText(booking)}</span>
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 space-y-4 lg:order-1">
          <Card title="Booking Details">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold">Test Site</dt><dd>{site ? `${siteLabel(site)}. ${site.name}` : booking.siteCode}</dd></div>
              <div><dt className="font-semibold">Slot</dt><dd>{day(booking.from)} {booking.start} to {day(booking.to)} {booking.end}</dd></div>
              <div><dt className="font-semibold">Organisation</dt><dd>{booking.orgSnapshot.name}<br />PAN {booking.orgSnapshot.pan}<br />{booking.orgSnapshot.address}</dd></div>
              <div><dt className="font-semibold">Systems</dt><dd>{systems.map((s) => s.name).join(", ") || "None"}</dd></div>
              <div><dt className="font-semibold">Purpose</dt><dd>{booking.purpose || "Not stated"}</dd></div>
              <div><dt className="font-semibold">Safety declaration</dt><dd>{booking.safety.at ? when(booking.safety.at) : "Not recorded"}. SOP version: {booking.safety.sopVersion ?? "none issued"}</dd></div>
            </dl>
          </Card>
          <Card title="Items">
            <Table head={["Item", "Provided By", "Quantity", "Rate", "Amount"]} rows={booking.lines.map((l) => [`${booking.siteCode}/${l.itemId} ${l.name}`, l.providedBy, `${l.qty} × ${l.units} (${l.unit})`, money(l.rate), money(l.amount)])} />
            <p className="mt-3 font-bold">Total, excluding taxes: {money(booking.total)}</p>
          </Card>
          {(isStaff || isAuthority) && providers.length > 0 && (
            <Card title="Third Party Providers">
              <Table head={["Item", "Provider", "Contact"]} rows={providers.map(({ l, i }) => [`${l.itemId} ${l.name}`, i?.providerName ?? "To be updated", i?.providerContact ?? "To be updated"])} />
            </Card>
          )}
        </div>

        <aside className="order-1 space-y-4 lg:order-2">
          <Card title="Progress">
            <Tracker booking={booking} />
          </Card>
          {error && <Notice tone="error">{error}</Notice>}
          {approver && step && (
            <Card title={step.name}>
              <div className="space-y-3">
                <Field label="Reference number (optional)"><input className={input} value={decisionRef} onChange={(e) => setDecisionRef(e.target.value)} /></Field>
                <Field label={step.needsDoc ? "Document (required)" : "Document (optional)"}>
                  <input type="file" className="text-xs" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { await readFile(f); setFile(f.name); } }} />
                </Field>
                <Field label="Reason (required to decline)"><textarea className={input} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <button type="button" className={btn} onClick={() => decide("approved")}>Approve</button>
                  <button type="button" className={btn2} onClick={() => decide("declined")}>Decline</button>
                </div>
              </div>
            </Card>
          )}
          {!step && status === "Pending" && !paid && (isAuthority || isStaff) && (
            <button type="button" className={btn} onClick={() => act({ step: "payment", decision: "paid", role: ROLE_NAMES[user.role] }, "Recorded payment for")}>Record Payment of {money(booking.total)}</button>
          )}
          {status === "Confirmed" && isAuthority && (
            <button type="button" className={btn} onClick={() => act({ step: "completed", decision: "completed", role: "Site Authority" }, "Marked test completed for")}>Mark Test Completed</button>
          )}
          {user.role === "applicant" && (status === "Pending" || status === "Confirmed") && (
            <Card title="Cancellation">
              <Field label="Reason"><input className={input} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <button type="button" className={`${btn2} mt-2`} onClick={() => (reason.trim() ? act({ step: "cancelled", decision: "cancelled", role: "Applicant", remarks: reason.trim() }, "Cancelled") : setError("A reason is required to cancel."))}>Cancel Booking</button>
            </Card>
          )}
          {user.role === "superadmin" && step && (
            <Card title="Assign Another Approver">
              <select className={input} aria-label="Approver" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Select a user</option>
                {data.users.filter((u) => u.active && (u.role === "approver" || u.role === "authority")).map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({ROLE_NAMES[u.role]})</option>
                ))}
              </select>
              <button type="button" className={`${btn2} mt-2`} disabled={!assignee} onClick={reassign}>Assign</button>
            </Card>
          )}
          <p className="flex h-28 items-center justify-center rounded bg-surface-alt text-sm text-muted">Map not available</p>
        </aside>
      </div>
    </div>
  );
}
