// Booking rules shared by the screens and the server: prices, availability, approval steps and status.
import type { Booking, DemoData, Event, Item, Line, Role, Site, Step, User } from "./data";

export const ROLE_NAMES: Record<Role, string> = { applicant: "Applicant", authority: "Site Authority", approver: "Approver", admin: "Admin", superadmin: "Super Admin" };

export const slug = (code: string) => code.toLowerCase();
export const siteLabel = (s: Site) => `${s.code}, ${s.location}${s.location === s.state ? "" : `, ${s.state}`}`;
// "Name, 12 km", or whichever of the two is known.
export const near = (name?: string, km?: string) => [name, km && `${km} km`].filter(Boolean).join(", ");
export const money = (n: number) => (n === 0 ? "Free" : `₹${n.toLocaleString("en-IN")}`);
export const sortItems = (items: Item[]) =>
  [...items].sort((a, b) => "PAES".indexOf(a.id[0]) - "PAES".indexOf(b.id[0]) || Number(a.id.slice(1)) - Number(b.id.slice(1)));

export function when(at: string | null | undefined) {
  if (!at) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(at));
}
export const day = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

// Today's date in India, as YYYY-MM-DD. Call it in the browser only: a page built earlier would hold the build date.
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export type Slot = { from: string; to: string; start: string; end: string };
export const dayCount = (s: Slot) => Math.max(1, Math.round((Date.parse(s.to) - Date.parse(s.from)) / 86400000) + 1);
const overlaps = (a: Slot, b: Slot) => `${a.from}T${a.start}` < `${b.to}T${b.end}` && `${b.from}T${b.start}` < `${a.to}T${a.end}`;

export function priceLine(i: Item, qty: number, slot: Slot, internalFree: boolean): Line {
  const days = dayCount(slot);
  const units = i.unit === "Room per night" ? Math.max(1, days - 1) : days;
  const amount = i.providedBy === "Internal" && internalFree ? 0 : i.rate * qty * units;
  return { itemId: i.id, name: i.name, unit: i.unit, qty, units, rate: i.rate, providedBy: i.providedBy, amount };
}

export type Status = "Pending" | "Confirmed" | "Completed" | "Declined" | "Cancelled";
const has = (b: Booking, d: Event["decision"]) => b.history.some((e) => e.decision === d);
export const approvedSteps = (b: Booking) => b.flow.filter((s) => b.history.some((e) => e.step === s.id && e.decision === "approved"));
export const currentStep = (b: Booking): Step | undefined => (has(b, "declined") || has(b, "cancelled") ? undefined : b.flow[approvedSteps(b).length]);

export function statusOf(b: Booking): Status {
  if (has(b, "declined")) return "Declined";
  if (has(b, "cancelled")) return "Cancelled";
  if (has(b, "completed")) return "Completed";
  if (!currentStep(b) && (b.total === 0 || has(b, "paid"))) return "Confirmed";
  return "Pending";
}

export function statusText(b: Booking) {
  const s = statusOf(b);
  if (s !== "Pending") return s;
  return `Pending: ${currentStep(b)?.name ?? "Payment"}`;
}

export function isOverdue(b: Booking) {
  const s = currentStep(b);
  if (!s?.days) return false;
  const opened = [...b.history].reverse().find((e) => e.at && (e.decision === "approved" || e.decision === "submitted"))?.at;
  return opened ? Date.now() > Date.parse(opened) + s.days * 86400000 : false;
}

export const conflictsWith = (site: Site, a: string, b: string) =>
  Boolean(site.items.find((i) => i.id === a)?.conflicts.includes(b) || site.items.find((i) => i.id === b)?.conflicts.includes(a));

// Why an item cannot be reserved for a slot, or null when it is free.
export function unavailable(data: DemoData, site: Site, itemId: string, qty: number, slot: Slot): string | null {
  const it = site.items.find((i) => i.id === itemId)!;
  const label = `${site.code}/${it.id} ${it.name}`;
  if (site.blocked.some((d) => d >= slot.from && d <= slot.to)) return `${label}: the Test Site is blocked on the selected date.`;
  const live = data.bookings.filter((b) => b.siteCode === site.code && !["Declined", "Cancelled"].includes(statusOf(b)) && overlaps(b, slot));
  const used = live.flatMap((b) => b.lines);
  const clash = used.find((l) => conflictsWith(site, itemId, l.itemId));
  if (clash) return `${label} is unavailable: it conflicts with ${clash.itemId}, which is reserved for this slot.`;
  const taken = used.filter((l) => l.itemId === itemId).reduce((n, l) => n + l.qty, 0);
  const stock = it.id[0] === "S" ? (it.quantity ?? 1) : 1;
  if (taken + qty > stock) return `${label} is unavailable for this slot.`;
  return null;
}

export function canAct(user: User | null, b: Booking, site: Site | undefined) {
  const s = currentStep(b);
  if (!user || !s || !site) return false;
  return s.assignee === "authority" ? user.role === "authority" && site.authorityUsers.includes(user.id) : s.assignee.includes(user.id);
}

export function canSee(user: User, b: Booking, data: DemoData) {
  if (user.role === "admin" || user.role === "superadmin") return true;
  if (user.role === "applicant") return b.orgId === user.orgId;
  const site = data.sites.find((s) => s.code === b.siteCode);
  if (user.role === "authority" && site?.authorityUsers.includes(user.id)) return true;
  return b.flow.some((s) => Array.isArray(s.assignee) && s.assignee.includes(user.id));
}

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
