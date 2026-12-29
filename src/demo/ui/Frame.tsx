"use client";

import { Suspense, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import TopBar from "@/components/shell/TopBar";
import Header, { type Collaborator } from "@/components/shell/Header";
import Navbar from "@/components/shell/Navbar";
import Footer from "@/components/shell/Footer";
import type { Role } from "../data";
import { ROLE_NAMES } from "../logic";
import { logout } from "../server/actions";
import { useData, useReady, useUser } from "../store";
import { Busy, btn } from "./common";

const small = "rounded bg-gov-navy px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white no-underline hover:bg-gov-deep";

function LogoutPress({ className }: { className: string }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button type="submit" disabled={pending} className={className}>
        Logout
      </button>
      {pending && <Busy label="Signing out…" />}
    </>
  );
}

const LogoutButton = ({ className }: { className: string }) => (
  <form action={logout}>
    <LogoutPress className={className} />
  </form>
);

function Account() {
  const user = useUser();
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
      <LogoutButton className={small} />
    </>
  );
}

// `menu` is off on a Test Site page, which has a menu of its own.
export default function Frame({ children, collaborator, menu = true }: { children: ReactNode; collaborator?: Collaborator | null; menu?: boolean }) {
  const data = useData();
  return (
    <>
      <TopBar>
        <Account />
      </TopBar>
      <Header collaborator={collaborator} />
      {menu && (
        <Suspense fallback={<div className="h-[3.25rem] bg-gov-blue" />}>
          <Navbar />
        </Suspense>
      )}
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
    <div className="flex min-h-dvh flex-col bg-surface-alt md:h-dvh md:overflow-hidden">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:px-4 focus:py-1 focus:text-sm">
        Skip to main content
      </a>
      <Header compact />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {user && (
          <nav aria-label="Dashboard" className="flex shrink-0 flex-col bg-gov-navy p-3 text-white md:w-56 md:overflow-y-auto">
            <ul className="flex flex-wrap gap-1 md:flex-col">
              {MENUS[user.role].map(([label, href]) => (
                <li key={href}>
                  <Link href={href} aria-current={path === href ? "page" : undefined} className={`block rounded-md px-3 py-2 text-[13px] font-medium no-underline ${path === href ? "bg-white/15 text-white" : "text-blue-100/80 hover:bg-white/10 hover:text-white"}`}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-white/10 px-3 pt-3 md:mt-auto">
              <p className="truncate text-[13px] font-semibold">{user.name}</p>
              <p className="text-[11px] text-blue-100/80">{ROLE_NAMES[user.role]}</p>
              <LogoutButton className="mt-2 w-full rounded border border-white/40 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-white/10" />
            </div>
          </nav>
        )}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 space-y-6 p-4 outline-none md:overflow-y-auto md:p-6">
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
    </div>
  );
}
