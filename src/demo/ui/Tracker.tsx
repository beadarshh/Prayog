"use client";

import type { Booking } from "../data";
import { currentStep, isOverdue, statusOf, when } from "../logic";

type Row = { label: string; state: "done" | "current" | "pending" | "stop"; note?: string };

function rowsOf(b: Booking): Row[] {
  const find = (step: string, decision: string) => b.history.find((e) => e.step === step && e.decision === decision);
  const note = (e?: { at: string | null; role?: string }) => (e ? [when(e.at), e.role].filter(Boolean).join(", ") : undefined);
  const rows: Row[] = [{ label: "Application Submitted", state: "done", note: note(find("submitted", "submitted")) }];
  const declined = b.history.find((e) => e.decision === "declined");
  const cancelled = b.history.find((e) => e.decision === "cancelled");
  const current = currentStep(b);
  for (const s of b.flow) {
    const ok = find(s.id, "approved");
    if (ok) rows.push({ label: s.name, state: "done", note: note(ok) });
    else if (declined?.step === s.id) return [...rows, { label: "Declined", state: "stop", note: `${s.name}. ${note(declined)}. Reason: ${declined.remarks}` }];
    else if (cancelled) break;
    else rows.push(s.id === current?.id ? { label: s.name, state: "current", note: `Pending with ${s.who}${isOverdue(b) ? ". Overdue" : ""}` } : { label: s.name, state: "pending" });
  }
  if (cancelled) {
    const paid = find("payment", "paid");
    if (paid) rows.push({ label: "Payment", state: "done", note: note(paid) });
    return [...rows, { label: "Cancelled", state: "stop", note: `By ${cancelled.role}. ${when(cancelled.at)}. Reason: ${cancelled.remarks}` }];
  }
  const paid = find("payment", "paid");
  if (b.total > 0) rows.push(paid ? { label: "Payment", state: "done", note: note(paid) } : current ? { label: "Payment", state: "pending" } : { label: "Payment", state: "current", note: "Pending payment by Applicant" });
  const status = statusOf(b);
  const confirmed = status === "Confirmed" || status === "Completed";
  const last = [...b.history].reverse().find((e) => e.decision === "approved" || e.decision === "paid");
  rows.push({ label: "Booking Confirmed", state: confirmed ? "done" : "pending", note: confirmed ? when(last?.at) : undefined });
  const done = find("completed", "completed");
  rows.push({ label: "Test Completed", state: done ? "done" : status === "Confirmed" ? "current" : "pending", note: done ? note(done) : status === "Confirmed" ? "Pending with Site Authority" : undefined });
  return rows;
}

const CIRCLE = {
  done: "border-green-700 bg-green-700 text-white",
  current: "border-gov-blue bg-surface-raised ring-4 ring-gov-blue/35",
  pending: "border-neutral-400 bg-surface-raised",
  stop: "border-red-700 bg-red-700 text-white",
};
const SPOKEN = { done: "Completed", current: "Current step", pending: "Pending", stop: "Stopped" };

export default function Tracker({ booking }: { booking: Booking }) {
  const rows = rowsOf(booking);
  return (
    <ol aria-label="Application progress">
      {rows.map((r, i) => (
        <li key={i} aria-current={r.state === "current" ? "step" : undefined} className="relative flex gap-3 pb-5 last:pb-0">
          {i < rows.length - 1 && <span aria-hidden="true" className={`absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5 ${r.state === "done" ? "bg-green-700" : "bg-neutral-300 dark:bg-neutral-700"}`} />}
          <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${CIRCLE[r.state]}`}>
            {r.state === "done" ? "✓" : r.state === "stop" ? "✕" : ""}
          </span>
          <span className="min-w-0 text-sm">
            <span className={`block ${r.state === "pending" ? "text-muted" : "font-semibold"}`}>
              {r.label}
              <span className="sr-only">: {SPOKEN[r.state]}</span>
            </span>
            {r.note && <span className="block text-xs text-muted">{r.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
