"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import TopBar from "@/components/shell/TopBar";
import Header, { type Collaborator } from "@/components/shell/Header";
import Navbar from "@/components/shell/Navbar";
import Footer from "@/components/shell/Footer";
import type { Role } from "../data";
import { ROLE_NAMES } from "../logic";
import { resetDemo, signIn, useData, useReady, useUser } from "../store";
import { btn } from "./common";

const small = "rounded bg-gov-navy px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white no-underline hover:bg-gov-deep";

function Account() {
  const user = useUser();
  const router = useRouter();
  if (!user)
    return (
      <>
        <Link href="/login" className={small}>
          Login
        </Link>
        <Link href="/register" className={small}>
          Register
        </Link>
      </>
    );
  return (
    <>
      <span className="hidden max-w-48 truncate lg:inline">{user.name}</span>
      <Link href="/app/dashboard" className={small}>
        Dashboard
      </Link>
      <button type="button" className={small} onClick={() => (signIn(null), router.push("/"))}>
        Logout
      </button>
    </>
  );
}

export default function Frame({ children, collaborator }: { children: ReactNode; collaborator?: Collaborator | null }) {
  const data = useData();
  return (
    <>
      <TopBar>
        <Account />
      </TopBar>
      <Header collaborator={collaborator} />
      <Suspense fallback={<div className="h-[3.25rem] bg-gov-blue" />}>
        <Navbar />
      </Suspense>
      {data.settings.notice && <p className="bg-t23-yellow px-4 py-2 text-center text-sm font-semibold text-black">{data.settings.notice}</p>}
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
    </>
  );
}

export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Frame>
      <div className="content-container space-y-6 px-4 py-8">
        <h1 className="border-b border-line pb-2 text-2xl font-bold text-ink">{title}</h1>
        {children}
      </div>
    </Frame>
  );
}

const MENUS: Record<Role, [string, string][]> = {
  applicant: [["Dashboard", "/app/dashboard"], ["Test Sites", "/sites"], ["New Application", "/app/book"], ["Bookings", "/app/bookings"], ["Systems", "/app/systems"], ["Organisation Profile", "/app/organisation"], ["My Profile", "/app/profile"]],
  authority: [["Dashboard", "/app/dashboard"], ["My Test Sites", "/app/site"], ["Bookings", "/app/bookings"], ["Organisation Profile", "/app/organisation"], ["My Profile", "/app/profile"]],
  approver: [["Dashboard", "/app/dashboard"], ["Bookings", "/app/bookings"], ["My Profile", "/app/profile"]],
  admin: [["Dashboard", "/app/dashboard"], ["Bookings", "/app/bookings"], ["Organisations", "/app/organisations"], ["My Profile", "/app/profile"]],
  superadmin: [
    ["Dashboard", "/app/super-admin"], ["Sites", "/app/super-admin/sites"], ["Items and Rates", "/app/super-admin/items"], ["Approval Flows", "/app/super-admin/flows"],
    ["Bookings", "/app/bookings"], ["Organisations", "/app/organisations"], ["Users and Roles", "/app/super-admin/users"], ["Safety and SOPs", "/app/super-admin/safety"],
    ["Collaborators", "/app/super-admin/collaborators"], ["Reports", "/app/super-admin/reports"], ["Settings", "/app/super-admin/settings"], ["Activity Log", "/app/super-admin/log"], ["My Profile", "/app/profile"],
  ],
};

// The frame of the signed-in pages. In the demo the role check runs in the browser; Stage B checks it on the server.
export function Dash({ title, roles, children }: { title: string; roles?: Role[]; children: ReactNode }) {
  const user = useUser();
  const ready = useReady();
  const path = usePathname();
  const allowed = user && (!roles || roles.includes(user.role));
  return (
    <>
      <TopBar>
        <Account />
      </TopBar>
      <Header />
      <div className="mx-auto flex w-full max-w-[96rem] flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
        {user && (
          <nav aria-label="Dashboard" className="shrink-0 md:w-52">
            <p className="mb-2 text-xs text-muted">{ROLE_NAMES[user.role]}</p>
            <ul className="flex flex-wrap gap-1 md:flex-col">
              {MENUS[user.role].map(([label, href]) => (
                <li key={href}>
                  <Link href={href} aria-current={path === href ? "page" : undefined} className={`block rounded px-3 py-2 text-sm no-underline ${path === href ? "bg-gov-blue font-semibold text-white" : "text-ink hover:bg-surface-alt"}`}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" className="mt-4 text-xs text-link underline" onClick={() => window.confirm("Reset all demo data to its starting state?") && resetDemo()}>
              Reset demo data
            </button>
          </nav>
        )}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 space-y-6 outline-none">
          <h1 className="border-b border-line pb-2 text-2xl font-bold text-ink">{title}</h1>
          {!ready ? (
            <p className="text-sm text-muted">Loading</p>
          ) : allowed ? (
            children
          ) : (
            <div className="space-y-3 text-sm">
              <p>{user ? "This page is not permitted for this role." : "Sign in to view this page."}</p>
              <Link href="/login" className={btn}>
                Login
              </Link>
            </div>
          )}
        </main>
      </div>
      <Footer />
    </>
  );
}
