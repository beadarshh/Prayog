import type { ReactNode } from "react";
import TopBar from "@/components/shell/TopBar";
import Header from "@/components/shell/Header";
import Footer from "@/components/shell/Footer";

// Login and register share the portal header, with the form in the middle of the page.
export default function AuthLayout({
  title,
  subtitle,
  wide = false,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-surface-alt">
      <TopBar />
      <Header />
      <main id="main-content" tabIndex={-1} className={`mx-auto w-full flex-1 px-4 py-10 outline-none ${wide ? "max-w-5xl" : "max-w-md"}`}>
        <h1 className="text-3xl font-semibold text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
        <div className={`mt-6 ${wide ? "overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-xl" : ""}`}>{children}</div>
      </main>
      <Footer />
    </div>
  );
}
