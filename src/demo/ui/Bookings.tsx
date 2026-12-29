"use client";

import { useState } from "react";
import Link from "next/link";
import { classForWeight, classLabel } from "@/config/drone";
import type { Booking, DemoData } from "../data";
import type { Result } from "../server/actions";
import { ROLE_NAMES, canAct, canSee, currentStep, day, isOverdue, money, siteLabel, statusOf, statusText, when } from "../logic";
import { run, useData, useUser } from "../store";
import { Card, Field, Notice, Table, btn, btn2, input, readFile, fileInput } from "./common";
import LocationMap from "./LocationMap";
import Details from "./Details";
import Tracker from "./Tracker";

export function BookingTable({ bookings, data, empty = "No bookings." }: { bookings: Booking[]; data: DemoData; empty?: string }) {
  return (
    <Table
      empty={empty}
      head={["Reference", "Test Site", "Organisation", "Applied by", "Date", "Amount", "Status", ""]}
      rows={bookings.map((b) => {
        const s = data.sites.find((x) => x.code === b.siteCode);
        return [
          <Link key="r" href={`/app/bookings/${b.ref}`} className="font-semibold">{b.ref}</Link>,
          s ? siteLabel(s) : b.siteCode,
          b.orgSnapshot.name,
          b.applicant?.name ?? "",
          day(b.from),
          money(b.total),
          <span key="s">{statusText(b)}{isOverdue(b) ? " (Overdue)" : ""}</span>,
          <Link key="v" href={`/app/bookings/${b.ref}`} className={btn2} aria-label={`View application ${b.ref}`}>View</Link>,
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
  const [decisionDate, setDecisionDate] = useState("");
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

  async function perform(change: Promise<Result>) {
    setError(null);
    const r = await change;
    if (r.error) setError(r.error);
    else setReason("");
  }

  function decide(decision: "approved" | "declined") {
    if (step) perform(run("decide", { ref: reference, stepId: step.id, decision, reference: decisionRef, decisionDate, reason, document: file }));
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
          <Card title="Organisation Applying">
            <Details
              rows={[
                ["Organisation", booking.orgSnapshot.name],
                ["PAN", booking.orgSnapshot.pan],
                ["GSTIN", booking.orgSnapshot.gstin],
                ["Registered address", booking.orgSnapshot.address],
                ["Authorised person", booking.contact?.person],
                ["Contact email", booking.contact?.email],
                ["Contact phone", booking.contact?.phone],
                ["Website", booking.contact?.website],
              ]}
            />
          </Card>
          <Card title="Application Filled By">
            <Details
              rows={[
                ["Name", booking.applicant?.name],
                ["Designation", booking.applicant?.designation],
                ["Email", booking.applicant?.email],
                ["Mobile number", booking.applicant?.mobile],
                ["Submitted on", when(booking.history.find((e) => e.decision === "submitted")?.at)],
              ]}
            />
          </Card>
          <Card title="Booking Details">
            <Details
              rows={[
                ["Test Site", site ? `${siteLabel(site)}. ${site.name}` : booking.siteCode],
                ["Slot", `${day(booking.from)} ${booking.start} to ${day(booking.to)} ${booking.end}`],
                ...(booking.height ? ([["Maximum flying height", `${booking.height} m`], ["Flight mode", booking.mode]] as [string, string | undefined][]) : []),
                ["Purpose of testing", booking.purpose || "Not stated"],
                ["Safety declaration accepted", booking.safety.at ? when(booking.safety.at) : "Not recorded"],
                ["Site SOP version", booking.safety.sopVersion ?? "None issued"],
              ]}
            />
          </Card>
          <Card title="Systems">
            <Table empty="No system was added to this application." head={["Name", "Category", "Take-off weight", "Class"]} rows={systems.map((s) => [s.name, s.category, `${s.weightKg} kg`, classLabel(classForWeight(s.weightKg))])} />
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
                  <input type="file" className={fileInput} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFile((await readFile(f)) ?? ""); }} />
                </Field>
                <Field label="Date of decision (outside agency, optional)"><input type="date" className={input} value={decisionDate} onChange={(e) => setDecisionDate(e.target.value)} /></Field>
                <Field label="Reason (required to decline)"><textarea className={input} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <button type="button" className={btn} onClick={() => decide("approved")}>Approve</button>
                  <button type="button" className={btn2} onClick={() => decide("declined")}>Decline</button>
                </div>
              </div>
            </Card>
          )}
          {!step && status === "Pending" && !paid && (isAuthority || isStaff) && (
            <button type="button" className={btn} onClick={() => perform(run("recordPayment", { ref: reference }))}>Record Payment of {money(booking.total)}</button>
          )}
          {status === "Confirmed" && isAuthority && (
            <button type="button" className={btn} onClick={() => perform(run("complete", { ref: reference }))}>Mark Test Completed</button>
          )}
          {user.role === "applicant" && (status === "Pending" || status === "Confirmed") && (
            <Card title="Cancellation">
              <Field label="Reason"><input className={input} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <button type="button" className={`${btn2} mt-2`} onClick={() => perform(run("cancel", { ref: reference, reason }))}>Cancel Booking</button>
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
              <button type="button" className={`${btn2} mt-2`} disabled={!assignee} onClick={() => perform(run("reassign", { ref: reference, userId: assignee }))}>Assign</button>
            </Card>
          )}
          <LocationMap sites={data.sites.filter((s) => s.code === booking.siteCode)} />
        </aside>
      </div>
    </div>
  );
}
