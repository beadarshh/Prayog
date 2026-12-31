"use client";

import { zoneInfo, zoneLabel, zonePermission } from "@/config/airspace";
import type { ReactNode } from "react";

export const btn = "inline-flex items-center justify-center rounded bg-accent px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50";
export const btn2 = "inline-flex items-center justify-center rounded border border-line bg-surface-raised px-3 py-1.5 text-sm font-semibold text-ink no-underline hover:bg-surface-alt disabled:opacity-40";
// A file field whose picker looks like a button.
export const fileInput =
  "max-w-full text-sm font-normal text-muted file:mr-3 file:cursor-pointer file:rounded file:border file:border-solid file:border-accent file:bg-surface-raised file:px-4 file:py-2 file:text-sm file:font-semibold file:text-link hover:file:bg-surface-alt";
export const input = "w-full rounded border border-line bg-surface-raised px-3 py-2 text-sm text-ink";

// Covers the page while the server works, so it is clear something is happening and nothing is pressed twice.
export function Busy({ label }: { label: string }) {
  return (
    <div className="fixed inset-0 z-[1000] flex cursor-wait items-center justify-center bg-black/40 p-4">
      <p role="status" className="flex items-center gap-3 rounded-lg border border-line bg-surface-raised px-6 py-4 text-sm font-semibold text-ink shadow-lg">
        <span aria-hidden="true" className="h-6 w-6 animate-spin rounded-full border-[3px] border-line border-t-accent" />
        {label}
      </p>
    </div>
  );
}

export function Card({ title, children, actions, id }: { title?: string; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded border border-line bg-surface-raised p-4">
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-bold text-heading">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-sm font-semibold text-ink">
      {label}
      <span className="mt-1 block font-normal">{children}</span>
      {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

// `cols` adds classes to a column, to set its width or alignment.
export function Table({ head, rows, empty = "No data", cols = [] }: { head: string[]; rows: ReactNode[][]; empty?: string; cols?: string[] }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`border-b-2 border-line px-2 py-2 font-semibold text-heading ${cols[i] ?? ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="align-top last:*:border-b-0">
              {r.map((c, j) => (
                <td key={j} className={`border-b border-line px-2 py-2 ${cols[j] ?? ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Notice = ({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) => (
  <p role={tone === "error" ? "alert" : "status"} className={`rounded border px-3 py-2 text-sm ${tone === "error" ? "border-red-600 text-red-700 dark:text-red-300" : "border-line bg-surface-alt text-ink"}`}>
    {children}
  </p>
);

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
// The airspace colour of a site or flying area, with the permission it needs.
export const zoneText = (zone?: string) => (zone ? `${zoneLabel(zone)}. ${zonePermission(zone)}` : undefined);

export function ZoneSelect({ value, onChange, label = "Airspace zone" }: { value?: string; onChange: (zone: string) => void; label?: string }) {
  return (
    <select aria-label={label} className={input} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">To be updated</option>
      {Object.entries(zoneInfo).map(([k, z]) => <option key={k} value={k}>{z.label}</option>)}
    </select>
  );
}
export const toCsv = (rows: (string | number)[][]) =>
  // A leading quote stops spreadsheet programs from running a cell as a formula.
  rows.map((r) => r.map((c) => `"${String(c).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(",")).join("\r\n");

// Reads a picked file as a data URL to send to the server. Pictures are scaled down first; documents over 3 MB are refused.
export async function readFile(file: File, maxWidth = 800): Promise<string | undefined> {
  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxWidth / bmp.width);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/webp", 0.8);
  }
  if (file.size > 3_000_000) return undefined;
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => resolve(undefined);
    r.readAsDataURL(file);
  });
}
