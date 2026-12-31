// All demo data for Prayog, in one typed file. Changes made during a demo are kept in browser storage (store.tsx).
// Every person, organisation, rate and booking here is sample data.

export type Role = "applicant" | "authority" | "approver" | "admin" | "superadmin";
export type SiteType = "FTC" | "CTL" | "ENL" | "PTL" | "EWR" | "CUR" | "WFR";
export type Letter = "P" | "A" | "E" | "S";
export type Unit = "Day" | "Room per night" | "Person per day" | "Vehicle per day";
export type Provider = "Internal" | "Third Party";
export type SiteStatus = "Draft" | "Published" | "Suspended" | "Closed";

export type Item = {
  id: string; // P1, A2 ...
  name: string;
  unit: Unit;
  rate: number;
  providedBy: Provider;
  providerName?: string;
  providerContact?: string;
  quantity?: number; // S items only
  padType?: "Pad" | "Runway";
  altitude?: string;
  los?: "VLOS" | "BVLOS";
  notam?: boolean;
  zone?: string; // A items: green, yellow or red
  conflicts: string[];
};

export type Step = {
  id: string;
  name: string;
  who: string; // shown as "Pending with ..."
  assignee: "authority" | string[]; // the Site Authority of the site, or named users
  condition: "always" | "notam";
  days?: number;
  needsDoc: boolean;
};

export type Site = {
  code: string; // FTC-01
  type: SiteType;
  name: string;
  location: string;
  state: string;
  coordinates?: string;
  address?: string;
  status: SiteStatus;
  collaborator?: { name: string; logo?: string; logoApproved: boolean };
  authorityOrgId?: string;
  authorityUsers: string[];
  contacts: { person?: string; phone?: string; email?: string; controlRoom?: string };
  specs: Partial<Record<"hours" | "days" | "weight" | "altitude" | "runwayLength" | "runwaySurface" | "elevation" | "network", string>>;
  airspace: { los?: string; notam?: string; zone?: string };
  nearby: { airport?: string; airportKm?: string; hospital?: string; hospitalKm?: string; fire?: string; fireKm?: string };
  photos: string[];
  siteMap?: string;
  ratesApproved: boolean;
  sample?: boolean;
  items: Item[];
  itemCounters: Record<Letter, number>;
  steps: Step[];
  blocked: string[];
};

export type Org = {
  id: string;
  name: string;
  pan: string;
  gstin: string;
  address: string;
  authorisedPerson: string;
  email: string;
  phone: string;
  website: string;
  logo?: string;
  documents: string[];
  kind: "applicant" | "authority";
};

export type User = { id: string; name: string; designation: string; mobile: string; email: string; role: Role; orgId?: string; active: boolean };
export type System = { id: string; orgId: string; name: string; category: string; weightKg: number };

export type Line = { itemId: string; name: string; unit: Unit; qty: number; units: number; rate: number; providedBy: Provider; amount: number };
export type Event = { step: string; decision: "submitted" | "approved" | "declined" | "paid" | "completed" | "cancelled" | "reassigned"; userId?: string; role?: string; at: string | null; remarks?: string };

export type Booking = {
  ref: string;
  siteCode: string;
  orgId: string;
  userId: string;
  systemIds: string[];
  from: string;
  to: string;
  start: string;
  end: string;
  purpose: string;
  applicant?: { name: string; designation: string; email: string; mobile: string }; // the person who filled the application
  contact?: { person: string; email: string; phone: string; website: string }; // their organisation
  height?: number; // maximum flying height applied for, in metres
  mode?: string; // VLOS or BVLOS
  lines: Line[];
  total: number;
  flow: Step[]; // copy of the site's flow at submission
  history: Event[];
  orgSnapshot: Pick<Org, "name" | "pan" | "gstin" | "address">;
  safety: { at: string | null; sopVersion: string | null };
};

export type DocTab = "Before the Test" | "During the Test" | "Emergency" | "Laboratories and Special Ranges" | "Site SOPs" | "Site Instructions";
export type DocVersion = { id?: string; version: string; issued: string; authority: string; file: string; data?: string; pending?: boolean };
export type Doc = { id: string; tab: DocTab; title: string; siteCode?: string; versions: DocVersion[] };
export type FacilityCard = { type: SiteType; title: string; text: string; hidden: boolean };
export type OrgChange = { id: string; orgId: string; field: "name" | "pan" | "gstin"; old: string; value: string; by: string; at: string; status: "Pending" | "Approved" | "Declined" };
export type Proposal = { id: string; siteCode: string; text: string; by: string; at: string; status: "Pending" | "Accepted" | "Declined" };
export type LogEntry = { at: string; user: string; action: string; old: string; value: string };

export type DemoData = {
  sites: Site[];
  orgs: Org[];
  users: User[];
  systems: System[];
  bookings: Booking[];
  docs: Doc[];
  cards: FacilityCard[];
  orgChanges: OrgChange[];
  proposals: Proposal[];
  log: LogEntry[];
  settings: { internalItemsFree: boolean; notice: string };
  siteCounters: Record<SiteType, number>;
  serial: number;
};

export const SITE_TYPES: Record<SiteType, string> = {
  FTC: "Flight Testing Centres",
  CTL: "Component Testing Laboratories",
  ENL: "Environmental Laboratories",
  PTL: "Provenance Testing Laboratories",
  EWR: "Electronic Warfare Ranges",
  CUR: "Counter-Drone Testing Ranges",
  WFR: "Weapon and Live Fire Ranges",
};
export const LAB_TYPES: SiteType[] = ["CTL", "ENL", "PTL"];

const CARD_TEXT: Record<SiteType, string> = {
  FTC: "Launch pads, runways and flight corridors for VLOS and BVLOS testing",
  CTL: "Testing of motors, propellers, batteries, ESCs and data links",
  ENL: "Thermal, humidity, altitude, vibration, dust, rain and EMI/EMC testing",
  PTL: "Verification of component origin, firmware and hardware security",
  EWR: "Testing under GNSS jamming, spoofing and radio frequency interference",
  CUR: "Evaluation of drone detection, tracking and neutralisation systems",
  WFR: "Payload release, munition and live fire trials under range safety control",
};

const step = (id: string, name: string, who: string, assignee: Step["assignee"]): Step => ({ id, name, who, assignee, condition: "always", needsDoc: false });

export const FLOW_TEMPLATES: Record<string, Step[]> = {
  Standard: [step("site", "Site Approval", "Site Authority", "authority")],
  Airfield: [
    step("site", "Site Approval", "Site Authority", "authority"),
    step("air-defence", "Air Defence Clearance", "Air Defence", ["u-approver"]),
    step("atc", "Flight Approval and NOTAM", "Air Traffic Control", ["u-approver"]),
  ],
  Laboratory: [step("tech", "Technical Review", "Laboratory In-charge", ["u-approver"]), step("slot", "Slot Approval", "Site Authority", "authority")],
  "Firing or EW Range": [step("site", "Site Approval", "Site Authority", "authority"), step("range", "Range Safety Clearance", "Range Safety Officer", ["u-approver"])],
};
const flow = (t: string) => structuredClone(FLOW_TEMPLATES[t]);

// ---------------------------------------------------------------- items
function item(id: string, name: string, rate: number, providedBy: Provider, extra: Partial<Item> = {}): Item {
  return {
    id,
    name,
    rate,
    providedBy,
    unit: "Day",
    conflicts: [],
    ...(providedBy === "Third Party" ? { providerName: "Sample provider", providerContact: "To be updated" } : {}),
    ...extra,
  };
}
const air = { altitude: "120 m", los: "VLOS" as const, notam: false };

const FTC01_ITEMS: Item[] = [
  item("P1", "Launch pad 1", 1000, "Internal", { padType: "Pad" }),
  item("P2", "Launch pad 2", 1000, "Internal", { padType: "Pad" }),
  item("P3", "Runway", 3500, "Internal", { padType: "Runway" }),
  item("A1", "Flying area", 1000, "Internal", air),
  item("A2", "Corridor, 50 km", 5000, "Internal", { ...air, los: "BVLOS", notam: true }),
  item("E1", "Genset, 10 kVA", 3500, "Third Party"),
  item("E2", "Battery charging station", 500, "Internal"),
  item("E3", "RTK base station", 1500, "Internal"),
  item("E4", "Telemetry recorder", 2000, "Internal"),
  item("E5", "Weather station", 500, "Internal"),
  item("E6", "Tethered hover stand", 1500, "Internal"),
  item("E7", "Tracking radar", 25000, "Third Party"),
  item("S1", "Lodging", 2000, "Third Party", { unit: "Room per night", quantity: 6 }),
  item("S2", "Meals", 600, "Third Party", { unit: "Person per day", quantity: 40 }),
  item("S3", "Local transport", 3000, "Third Party", { unit: "Vehicle per day", quantity: 3 }),
  item("S4", "Ambulance", 5000, "Third Party", { quantity: 1 }),
  item("S5", "Fire tender", 8000, "Third Party", { quantity: 1 }),
  item("S6", "Safety pilot", 3000, "Internal", { quantity: 2 }),
];
const short = () => structuredClone(FTC01_ITEMS.filter((i) => ["P1", "P3", "A1", "A2", "E1", "E2", "S1", "S2"].includes(i.id)));
const counters = (items: Item[]) => {
  const c = { P: 0, A: 0, E: 0, S: 0 };
  for (const i of items) c[i.id[0] as Letter] = Math.max(c[i.id[0] as Letter], Number(i.id.slice(1)));
  return c;
};

function site(code: string, name: string, state: string, items: Item[], template: string, extra: Partial<Site> = {}): Site {
  return {
    code,
    type: code.slice(0, 3) as SiteType,
    name,
    state,
    location: state,
    status: "Published",
    authorityOrgId: "o-aero",
    authorityUsers: ["u-authority"],
    contacts: {},
    specs: { hours: "06:00 to 18:00", days: "All days", weight: "25 kg", altitude: "120 m" },
    airspace: {},
    nearby: {},
    photos: [],
    ratesApproved: false,
    items,
    itemCounters: counters(items),
    steps: flow(template),
    blocked: [],
    ...extra,
  };
}

const SITES: Site[] = [
  site("FTC-01", "Karnataka Testing Site", "Karnataka", structuredClone(FTC01_ITEMS), "Standard", { location: "Chikkaballapura", specs: { hours: "06:00 to 18:00", days: "All days", weight: "25 kg", altitude: "120 m", runwayLength: "To be updated" } }),
  site("FTC-02", "Coastal Corridor Test Site", "Gujarat", short(), "Standard"),
  site("FTC-03", "Himalayan Foothills Test Range", "Uttarakhand", short(), "Standard"),
  site("FTC-04", "Thar Desert Test Range", "Rajasthan", short(), "Airfield"),
  site("FTC-05", "CISF Noida Unit", "Uttar Pradesh", short(), "Standard", { authorityOrgId: undefined, authorityUsers: [] }),
  site(
    "CTL-01",
    "Sample Component Laboratory",
    "Karnataka",
    [item("E1", "Thrust bench", 1500, "Internal"), item("E2", "Battery cycler", 1000, "Internal"), item("S1", "Lodging", 2000, "Third Party", { unit: "Room per night", quantity: 4 })],
    "Laboratory",
    { sample: true, specs: { hours: "09:00 to 17:00", days: "Monday to Friday" } },
  ),
];

// ---------------------------------------------------------------- people
const org = (id: string, name: string, pan: string, gstin: string, address: string, person: string, kind: Org["kind"]): Org => ({
  id, name, pan, gstin, address, authorisedPerson: person, email: `${id.slice(2)}@prayog.demo`, phone: "9800000000", website: "", documents: [], kind,
});

const ORGS: Org[] = [
  org("o-sky", "Skyline Dynamics Pvt Ltd", "AABCS2345B", "29AABCS2345B1Z9", "Bengaluru, Karnataka", "Kiran Menon", "applicant"),
  org("o-vayu", "Vayu Robotics Pvt Ltd", "AAECV3456C", "27AAECV3456C1Z4", "Pune, Maharashtra", "Farah Siddiqui", "applicant"),
  org("o-aero", "Aeroscope Test Ranges Pvt Ltd", "AAACA1234A", "05AAACA1234A1Z5", "Dehradun, Uttarakhand", "Anita Rawat", "authority"),
];

const user = (id: string, name: string, role: Role, designation: string, orgId?: string): User => ({
  id, name, role, designation, orgId, mobile: "9800000000", email: `${id.slice(2)}@prayog.demo`, active: true,
});

const USERS: User[] = [
  user("u-applicant", "Kiran Menon", "applicant", "Operations Lead", "o-sky"),
  user("u-farah", "Farah Siddiqui", "applicant", "Director", "o-vayu"),
  user("u-authority", "Anita Rawat", "authority", "Site Manager", "o-aero"),
  user("u-approver", "Demo Approver", "approver", "Approving Officer"),
  user("u-admin", "Portal Admin", "admin", "Administrator"),
  user("u-super", "Demo Super Admin", "superadmin", "DFI"),
];
export const DEMO_LOGINS: { role: Role; label: string; email: string }[] = [
  { role: "applicant", label: "Applicant", email: "applicant@prayog.demo" },
  { role: "authority", label: "Site Authority", email: "authority@prayog.demo" },
  { role: "approver", label: "Approver", email: "approver@prayog.demo" },
  { role: "admin", label: "Admin", email: "admin@prayog.demo" },
  { role: "superadmin", label: "Super Admin", email: "super@prayog.demo" },
];

const SYSTEMS: System[] = [
  { id: "d1", orgId: "o-sky", name: "Surveyor X4", category: "Rotorcraft", weightKg: 4.5 },
  { id: "d2", orgId: "o-sky", name: "Heavy Lifter H8", category: "Rotorcraft", weightKg: 24 },
  { id: "d3", orgId: "o-sky", name: "Test", category: "Rotorcraft", weightKg: 150 },
  { id: "d4", orgId: "o-vayu", name: "Falcon FW-2", category: "Aeroplane", weightKg: 6.2 },
];

// ---------------------------------------------------------------- sample bookings
type Sample = { n: number; site: string; org: "o-sky" | "o-vayu"; day: string; items: string[]; approved: number; end?: "declined" | "cancelled" | "completed" | "paid" };

function sample({ n, site: code, org: orgId, day, items, approved, end }: Sample): Booking {
  const s = SITES.find((x) => x.code === code)!;
  const userId = orgId === "o-sky" ? "u-applicant" : "u-farah";
  const lines: Line[] = items.map((id) => {
    const i = s.items.find((x) => x.id === id)!;
    return { itemId: id, name: i.name, unit: i.unit, qty: 1, units: 1, rate: i.rate, providedBy: i.providedBy, amount: i.providedBy === "Internal" ? 0 : i.rate };
  });
  const steps = structuredClone(s.steps);
  const history: Event[] = [{ step: "submitted", decision: "submitted", userId, role: "Applicant", at: `2026-12-${String(n - 30).padStart(2, "0")}T10:15:00+05:30` }];
  steps.slice(0, approved).forEach((st, i) =>
    history.push({ step: st.id, decision: "approved", role: st.who, at: `2026-12-${String(n - 29).padStart(2, "0")}T1${i + 1}:30:00+05:30` }),
  );
  if (end === "declined") history.push({ step: steps[approved].id, decision: "declined", role: steps[approved].who, at: "2026-12-12T16:00:00+05:30", remarks: "Site not available on the requested date." });
  if (end === "cancelled") history.push({ step: "cancelled", decision: "cancelled", userId, role: "Applicant", at: "2026-12-18T09:00:00+05:30", remarks: "Schedule changed." });
  if (end === "paid" || end === "completed") history.push({ step: "payment", decision: "paid", role: "Site Authority", at: null });
  if (end === "completed") history.push({ step: "completed", decision: "completed", role: "Site Authority", at: "2026-12-12T18:00:00+05:30" });
  const o = ORGS.find((x) => x.id === orgId)!;
  return {
    ref: `${code.replace("-", "")}-2612-${String(n).padStart(4, "0")}`,
    siteCode: code, orgId, userId, systemIds: [orgId === "o-sky" ? "d1" : "d4"],
    from: day, to: day, start: "09:00", end: "17:00", purpose: "Sample booking", lines,
    total: lines.reduce((a, l) => a + l.amount, 0), flow: steps, history,
    orgSnapshot: { name: o.name, pan: o.pan, gstin: o.gstin, address: o.address },
    safety: { at: history[0].at, sopVersion: null },
  };
}

const BOOKINGS: Booking[] = [
  sample({ n: 38, site: "FTC-01", org: "o-sky", day: "2026-12-12", items: ["P1", "A1"], approved: 1, end: "completed" }),
  sample({ n: 39, site: "FTC-01", org: "o-vayu", day: "2026-12-28", items: ["P2", "E1"], approved: 1, end: "paid" }),
  sample({ n: 40, site: "FTC-02", org: "o-vayu", day: "2026-12-24", items: ["P1"], approved: 0, end: "declined" }),
  sample({ n: 41, site: "FTC-04", org: "o-vayu", day: "2027-01-05", items: ["P1", "A1"], approved: 1 }),
  sample({ n: 42, site: "FTC-04", org: "o-sky", day: "2027-01-08", items: ["P3", "A2"], approved: 2 }),
  sample({ n: 43, site: "FTC-01", org: "o-sky", day: "2027-01-04", items: ["P1", "E2"], approved: 0 }),
  sample({ n: 44, site: "CTL-01", org: "o-vayu", day: "2027-01-11", items: ["E1"], approved: 1 }),
  sample({ n: 45, site: "FTC-03", org: "o-sky", day: "2026-12-30", items: ["P1", "E1"], approved: 1 }),
  sample({ n: 46, site: "FTC-01", org: "o-sky", day: "2026-12-29", items: ["P2"], approved: 0, end: "cancelled" }),
];

// ---------------------------------------------------------------- safety documents: titles only, no content
const titles: Record<Exclude<DocTab, "Site SOPs" | "Site Instructions">, string[]> = {
  "Before the Test": ["Pre-flight checklist", "Documents to carry", "Battery and fuel handling", "Weather limits", "Site briefing"],
  "During the Test": ["Range safety rules", "Flight safety and geofence limits", "Communication with the site team", "Conditions for stopping a test"],
  Emergency: ["Loss of link or flyaway", "Crash and recovery", "Fire including battery fire", "Medical emergency", "Incident reporting"],
  "Laboratories and Special Ranges": ["Laboratory safety", "Electronic warfare range procedure", "Live fire range procedure", "Counter-drone test procedure"],
};

export const seed: DemoData = {
  sites: SITES,
  orgs: ORGS,
  users: USERS,
  systems: SYSTEMS,
  bookings: BOOKINGS,
  docs: Object.entries(titles).flatMap(([tab, list]) => list.map((title, i) => ({ id: `${tab[0]}${i}`, tab: tab as DocTab, title, versions: [] }))),
  cards: (Object.keys(SITE_TYPES) as SiteType[]).map((type) => ({ type, title: SITE_TYPES[type], text: CARD_TEXT[type], hidden: false })),
  orgChanges: [],
  proposals: [],
  log: [],
  settings: { internalItemsFree: true, notice: "" },
  siteCounters: { FTC: 5, CTL: 1, ENL: 0, PTL: 0, EWR: 0, CUR: 0, WFR: 0 },
  serial: 46,
};
