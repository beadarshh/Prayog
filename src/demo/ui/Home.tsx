"use client";

import Link from "next/link";
import { LuCpu, LuFingerprint, LuPlane, LuRadar, LuRadio, LuTarget, LuThermometer } from "react-icons/lu";
import Hero from "@/components/home/Hero";
import type { SiteType } from "../data";
import { useData } from "../store";
import Frame from "./Frame";
import { Card } from "./common";
import { SafetyDocs, EmergencyContacts } from "./Safety";

const ICONS: Record<SiteType, typeof LuPlane> = { FTC: LuPlane, CTL: LuCpu, ENL: LuThermometer, PTL: LuFingerprint, EWR: LuRadio, CUR: LuRadar, WFR: LuTarget };

export default function Home() {
  const data = useData();
  return (
    <Frame>
      <Hero />
      <div className="content-container space-y-8 px-4 py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section>
            <h2 className="mb-2 text-2xl font-bold text-heading">About Prayog</h2>
            <p>Prayog is the booking portal of Drone Federation India for test ranges and laboratories. Registered organisations can view facilities, check slot availability and apply for sites, equipment and services.</p>
          </section>
          <Card title="Quick Links">
            <ul className="space-y-1 text-sm">
              <li><Link href="/sites">Test Sites</Link></li>
              <li><Link href="/how-it-works">Booking Procedure</Link></li>
              <li><Link href="/register">Organisation Registration</Link></li>
              <li><Link href="/safety">Safety and SOPs</Link></li>
            </ul>
          </Card>
        </div>

        <section>
          <h2 className="mb-3 text-2xl font-bold text-heading">Types of Testing Facilities</h2>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {data.cards.filter((c) => !c.hidden).map((c) => {
              const Icon = ICONS[c.type];
              const n = data.sites.filter((s) => s.type === c.type && s.status === "Published").length;
              return (
                <li key={c.type} className="flex flex-col rounded border border-line bg-surface-raised p-4">
                  <Icon className="h-8 w-8 text-link" aria-hidden="true" />
                  <h3 className="mt-2 font-bold text-heading">{c.title}</h3>
                  <p className="mt-1 flex-1 text-sm">{c.text}</p>
                  {n ? (
                    <p className="mt-3 text-sm">
                      {n} {n === 1 ? "site" : "sites"}. <Link href={`/sites?type=${c.type}`} className="font-semibold">View Sites</Link>
                    </p>
                  ) : (
                    <p className="mt-3 text-sm text-muted">No sites listed at present</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className="grid grid-cols-1 gap-6 pt-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Card title="Safety Guidelines and SOPs">
            <SafetyDocs />
          </Card>
          <EmergencyContacts />
        </div>
      </div>
    </Frame>
  );
}
