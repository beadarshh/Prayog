// The changes the screens can ask for, with what each one needs. The rules are in the database: db/prayog/api.sql.
import type { Item, Letter, Site, SiteType, Step } from "../data";

export type Commands = {
  submit: { code: string; from: string; to: string; start: string; end: string; picked: Record<string, number>; systemIds: string[]; purpose: string; height?: number; mode?: string; agreed: boolean };
  decide: { ref: string; stepId: string; decision: "approved" | "declined"; reference?: string; decisionDate?: string; reason?: string; document?: string };
  reassign: { ref: string; userId: string };
  recordPayment: { ref: string };
  complete: { ref: string };
  cancel: { ref: string; reason: string };
  blockDate: { code: string; date: string; remove?: boolean };
  propose: { code: string; text: string };
  decideProposal: { id: string; status: "Accepted" | "Declined" };
  addSite: { type: SiteType; name: string; location: string; state: string; template: string };
  saveSite: { code: string; patch: Partial<Site> };
  setSiteStatus: { code: string; status: Site["status"]; cancel?: string[]; reason?: string };
  duplicateSite: { code: string };
  addItems: { code: string; items: { letter: Letter; item: Omit<Item, "id" | "conflicts">; conflicts?: string[] }[] };
  retireItem: { code: string; id: string };
  setRate: { code: string; id: string; rate: number };
  setZone: { code: string; id: string; zone: string };
  approveRates: { code: string; value: boolean };
  saveFlow: { code: string; steps: Step[] };
  saveSetting: { key: "internal_items_free" | "notice_text"; value: boolean | string };
  saveCard: { type: SiteType; text?: string; hidden?: boolean };
  updateUser: { id: string; role?: string; active?: boolean };
  addUser: { name: string; email: string; role: string; password: string; orgId?: string };
  updateProfile: { name: string; designation: string; mobile: string; email: string };
  saveOrganisation: { fields: Record<"name" | "pan" | "gstin" | "address" | "authorisedPerson" | "email" | "phone" | "website", string>; logo?: string; documents?: { name: string; data: string }[] };
  addOrganisation: { fields: Record<"name" | "pan" | "gstin" | "address" | "authorisedPerson" | "email" | "phone" | "website", string> };
  decideOrgChange: { id: string; status: "Approved" | "Declined" };
  addSystem: { name: string; category: string; weightKg: number };
  uploadDoc: { docId: string; siteCode?: string; tab: string; title: string; version: string; issued: string; authority: string; file: string };
  approveDoc: { versionId: string };
};
