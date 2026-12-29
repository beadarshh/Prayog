"use client";

import { useState } from "react";
import Link from "next/link";
import { LuArrowDown, LuBuilding2, LuCalendarClock, LuCircleCheck, LuFileText, LuListChecks, LuUserCheck } from "react-icons/lu";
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

// The six steps as a flow: down the page on small screens; on wide screens left to right, then back right to left.
const PROCEDURE = [
  { icon: LuBuilding2, title: "Organisation Registration", text: "The organisation registers with its PAN and adds its systems." },
  { icon: LuCalendarClock, title: "Test Site and Slot", text: "A Test Site, date and time are selected." },
  { icon: LuListChecks, title: "Items", text: "At least one Item of the Test Site is selected." },
  { icon: LuFileText, title: "Application", text: "The safety declaration is accepted and one application is submitted." },
  { icon: LuUserCheck, title: "Approval", text: "The application passes through the approval steps of the Test Site." },
  { icon: LuCircleCheck, title: "Payment and Confirmation", text: "Any amount payable is paid. The booking is then confirmed." },
];

const right = "lg:left-full lg:top-1/2 lg:ml-2 lg:mt-0 lg:-translate-y-1/2 lg:translate-x-0 lg:-rotate-90";
const left = "lg:left-auto lg:right-full lg:top-1/2 lg:mr-2 lg:mt-0 lg:-translate-y-1/2 lg:translate-x-0 lg:rotate-90";
// Where each step sits on wide screens, and which way the arrow to the next one points.
const LAYOUT = [
  { place: "lg:col-start-1 lg:row-start-1", arrow: right },
  { place: "lg:col-start-2 lg:row-start-1", arrow: right },
  { place: "lg:col-start-3 lg:row-start-1", arrow: "" },
  { place: "lg:col-start-3 lg:row-start-2", arrow: left },
  { place: "lg:col-start-2 lg:row-start-2", arrow: left },
  { place: "lg:col-start-1 lg:row-start-2", arrow: "" },
];

export function Procedure() {
  return (
    <Page title="Booking Procedure">
      <ol className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        {PROCEDURE.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className={`relative flex flex-col items-center rounded border border-line bg-surface-raised p-5 text-center ${LAYOUT[i].place}`}>
            <span className="flex size-14 items-center justify-center rounded-full bg-accent text-white">
              <Icon aria-hidden className="size-7" />
            </span>
            <span className="mt-3 text-sm font-semibold text-muted">Step {i + 1}</span>
            <h2 className="font-bold text-heading">{title}</h2>
            <p className="mt-1 text-sm">{text}</p>
            {i < PROCEDURE.length - 1 && <LuArrowDown aria-hidden className={`absolute left-1/2 top-full mt-2 size-6 -translate-x-1/2 text-muted ${LAYOUT[i].arrow}`} />}
          </li>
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
