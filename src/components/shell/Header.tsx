/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { site } from "@/config/site";

export type Collaborator = { name: string; logo?: string; logoApproved: boolean };

// The one header of the portal: Prayog mark and wordmark at the left, the DFI logo at the right. A Test Site page passes
// its collaborator, whose logo (only when approved in writing) or name stands before the DFI logo.
export default function Header({ collaborator }: { collaborator?: Collaborator | null }) {
  return (
    <header className="relative z-20 border-b border-line bg-surface-raised shadow-sm">
      <div className="page-container flex h-24 items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-ink no-underline sm:gap-3" aria-label="Prayog, home">
          <img src="/logos/prayog.svg" alt="" width={64} height={64} className="h-10 w-10 shrink-0 md:h-14 md:w-14" />
          <span className="flex min-w-0 flex-col leading-tight">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-2xl font-bold tracking-tight text-heading md:text-3xl">{site.name}</span>
            <span lang="hi" className="text-sm font-semibold text-muted md:text-base">
              {site.nameHi}
            </span>
          </span>
          <span className="text-[10px] text-muted md:text-xs">{site.tagline}</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-3">
          {collaborator?.name &&
            (collaborator.logoApproved && collaborator.logo ? (
              <img src={collaborator.logo} alt={collaborator.name} className="h-10 w-auto max-w-20 object-contain sm:h-14 sm:max-w-40" />
            ) : (
              <span className="max-w-20 text-right text-[10px] font-semibold leading-tight text-ink sm:max-w-48 sm:text-xs">{collaborator.name}</span>
            ))}
          <img src="/logos/dfi.png" alt="Drone Federation India" width={480} height={158} className="h-8 w-auto dark:hidden sm:h-11" />
          <img src="/logos/dfi-dark.png" alt="Drone Federation India" width={480} height={158} className="hidden h-8 w-auto dark:block sm:h-11" />
        </div>
      </div>
    </header>
  );
}
