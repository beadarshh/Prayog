import Link from "next/link";
import DarkModeToggle from "./DarkModeToggle";
import Header from "./Header";

// The header for dashboards and hosted pages: the portal header with a slim utility strip above it.
export default function MinimalBar() {
  return (
    <>
      <div className="flex items-center justify-end gap-4 border-b border-line bg-surface-raised px-4 py-1 text-xs">
        <DarkModeToggle />
        <Link href="/" className="font-semibold text-link">
          Back to website
        </Link>
      </div>
      <Header />
    </>
  );
}
