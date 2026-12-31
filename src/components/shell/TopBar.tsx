import AccessibilityTools from "./AccessibilityTools";

// The thin bar at the very top: skip link, accessibility tools and, passed in by the frame, Login and Register.
export default function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="border-b border-line bg-surface-raised text-[11px] text-ink">
      <div className="page-container flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-1">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <a href="#main-content" className="font-semibold uppercase text-ink hover:text-link">
            Skip to main content
          </a>
          <AccessibilityTools />
        </div>
        {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}
