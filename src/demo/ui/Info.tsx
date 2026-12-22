"use client";

import { useState } from "react";
import Link from "next/link";
import { Page } from "./Frame";
import { Card, Field, input } from "./common";
import { SafetyDocs } from "./Safety";

export function About() {
  return (
    <Page title="About Prayog">
      <p>Prayog is the booking portal of Drone Federation India for test ranges and laboratories. Registered organisations can view facilities, check slot availability and apply for sites, equipment and services.</p>
      <p><Link href="/how-it-works">Booking Procedure</Link></p>
    </Page>
  );
}

export function Procedure() {
  const steps = [
    ["Organisation Registration", "The organisation registers with its PAN and adds its systems."],
    ["Test Site and Slot", "A Test Site, date and time are selected."],
    ["Items", "At least one Item of the Test Site is selected."],
    ["Application", "The safety declaration is accepted and one application is submitted."],
    ["Approval", "The application passes through the approval steps of the Test Site."],
    ["Payment and Confirmation", "Any amount payable is paid. The booking is then confirmed."],
  ];
  return (
    <Page title="Booking Procedure">
      <ol className="space-y-3">
        {steps.map(([h, t], i) => (
          <li key={h}><h2 className="font-bold text-heading">{i + 1}. {h}</h2><p>{t}</p></li>
        ))}
      </ol>
    </Page>
  );
}

export function Help() {
  const faqs = [
    ["When is a booking confirmed?", "A booking is confirmed when all approval steps of the Test Site and any payment are complete."],
    ["Why is a Test Site not listed for my system?", "Only published Test Sites are listed. The weight and altitude limits of each Test Site are given on its page."],
    ["What happens if an application is declined?", "The application ends, all Items are released and the reason is shown on the booking."],
  ];
  return (
    <Page title="Help">
      <Card title="Frequently Asked Questions">
        {faqs.map(([q, a]) => (
          <details key={q} className="border-b border-line py-2"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-1 text-sm">{a}</p></details>
        ))}
      </Card>
    </Page>
  );
}

export function SafetyPage() {
  const [q, setQ] = useState("");
  return (
    <Page title="Safety Guidelines and SOPs">
      <div className="max-w-xs"><Field label="Search Site SOPs by site code"><input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="FTC-01" /></Field></div>
      <SafetyDocs search={q} />
    </Page>
  );
}
