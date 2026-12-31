/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { site } from "@/config/site";

export type Collaborator = { name: string; logo?: string; logoApproved: boolean };

// The one header of the portal: Prayog mark and wordmark at the left, the DFI logo at the right. A Test Site page passes
// its collaborator, whose logo (only when approved in writing) or name stands before the DFI logo.
// The dashboard uses the compact form: a thin, full-width bar, with its account controls passed in as children.
export default function Header({ collaborator, compact = false, children }: { collaborator?: Collaborator | null; compact?: boolean; children?: React.ReactNode }) {
  return (
    <header className="relative z-20 border-b border-line bg-surface-raised shadow-sm">
      <div className={`flex items-center justify-between gap-3 px-4 ${compact ? "h-14" : "page-container h-24"}`}>
        <Link href="/" className="flex min-w-0 items-center gap-2 text-ink no-underline sm:gap-3" aria-label="Prayog, home">
          <img src="/logos/prayog.svg" alt="" width={64} height={64} className={`shrink-0 ${compact ? "h-8 w-8" : "h-10 w-10 md:h-14 md:w-14"}`} />
          <span className="flex min-w-0 flex-col leading-tight">
          {/* Both names share one style, so neither reads as an afterthought. */}
          <span className={`flex flex-wrap items-baseline gap-x-2 ${compact ? "text-base" : "text-xl"} font-bold tracking-tight text-heading ${compact ? "" : "sm:text-2xl md:text-3xl"}`}>
            <span>{site.name}</span>
            <span lang="hi" className="border-l-2 border-heading/40 pl-2">{site.nameHi}</span>
          </span>
          {!compact && <span className="text-[10px] text-muted md:text-xs">{site.tagline}</span>}
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-3">
          {collaborator?.name &&
            (collaborator.logoApproved && collaborator.logo ? (
              <img src={collaborator.logo} alt={collaborator.name} className="h-10 w-auto max-w-20 object-contain sm:h-14 sm:max-w-40" />
            ) : (
              <span className="max-w-20 text-right text-[10px] font-semibold leading-tight text-ink sm:max-w-48 sm:text-xs">{collaborator.name}</span>
            ))}
          <a href="https://www.dronefederation.in/" className="shrink-0">
            <img src="/logos/dfi.png" alt="Drone Federation India" width={480} height={158} className={`w-auto dark:hidden ${compact ? "h-7" : "h-8 sm:h-11"}`} />
            <img src="/logos/dfi-dark.png" alt="Drone Federation India" width={480} height={158} className={`hidden w-auto dark:block ${compact ? "h-7" : "h-8 sm:h-11"}`} />
          </a>
          {children}
        </div>
      </div>
    </header>
  );
}
