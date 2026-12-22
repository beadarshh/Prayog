import AccessibilityTools from "./AccessibilityTools";

// The thin bar at the very top: skip link, accessibility tools and, passed in by the frame, Login and Register.
export default function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="border-b border-line bg-surface-raised text-[11px] text-ink">
      <div className="page-container flex min-w-0 flex-wrap items-center justify-end gap-x-5 gap-y-1 px-4 py-1 text-right">
        <a href="#main-content" className="font-semibold uppercase text-ink hover:text-link">
          Skip to main content
        </a>
        <AccessibilityTools />
        {children && <div className="flex items-center gap-2 border-l border-line pl-4">{children}</div>}
      </div>
    </div>
  );
}
