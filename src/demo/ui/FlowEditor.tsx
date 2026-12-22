"use client";

import { useState } from "react";
import { FLOW_TEMPLATES, type Site, type Step } from "../data";
import { change, useData, useUser } from "../store";
import { Field, Notice, btn, btn2, input } from "./common";

// The approval steps of one site. Changes apply to new applications only, as each application keeps its own copy.
export default function FlowEditor({ site }: { site: Site }) {
  const data = useData();
  const user = useUser()!;
  const [steps, setSteps] = useState<Step[]>(() => structuredClone(site.steps));
  const [msg, setMsg] = useState<string | null>(null);
  const approvers = data.users.filter((u) => u.role === "approver" && u.active);
  const set = (i: number, patch: Partial<Step>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, by: number) => {
    const next = [...steps];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setSteps(next);
  };
  function save() {
    const err = change(
      (d) => {
        if (!steps.length) throw new Error("A flow must have at least one approval step.");
        if (steps.some((s) => !s.name.trim() || !s.who.trim() || (s.assignee !== "authority" && !s.assignee.length))) throw new Error("Each step needs a name, an approver title and an approver.");
        if (steps.every((s) => s.condition === "notam")) throw new Error("At least one step must apply to every application.");
        d.sites.find((s) => s.code === site.code)!.steps = steps;
      },
      { user: user.name, action: `Approval flow of ${site.code}`, old: site.steps.map((s) => s.name).join(" > "), value: steps.map((s) => s.name).join(" > ") },
    );
    setMsg(err ?? "Saved. The flow applies to new applications.");
  }
  return (
    <div className="space-y-3">
      <Field label="Start from a template">
        <select className={input} value="" onChange={(e) => e.target.value && setSteps(structuredClone(FLOW_TEMPLATES[e.target.value]))}>
          <option value="">Select a template</option>
          {Object.keys(FLOW_TEMPLATES).map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.id} className="rounded border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={`Step ${i + 1} name`}><input className={input} value={s.name} onChange={(e) => set(i, { name: e.target.value })} /></Field>
              <Field label="Approver title"><input className={input} value={s.who} onChange={(e) => set(i, { who: e.target.value })} /></Field>
              <Field label="Approver">
                <select className={input} value={s.assignee === "authority" ? "authority" : (s.assignee[0] ?? "")} onChange={(e) => set(i, { assignee: e.target.value === "authority" ? "authority" : [e.target.value] })}>
                  <option value="authority">Site Authority of this site</option>
                  {approvers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </Field>
              <Field label="Condition">
                <select className={input} value={s.condition} onChange={(e) => set(i, { condition: e.target.value as Step["condition"] })}>
                  <option value="always">Always</option>
                  <option value="notam">Only when an item needing a NOTAM is selected</option>
                </select>
              </Field>
              <Field label="Target time in days (optional)"><input type="number" min="1" className={input} value={s.days ?? ""} onChange={(e) => set(i, { days: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              <Field label="Document must be uploaded">
                <select className={input} value={s.needsDoc ? "yes" : "no"} onChange={(e) => set(i, { needsDoc: e.target.value === "yes" })}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </Field>
            </div>
            <div className="mt-2 flex gap-2">
              <button type="button" className={btn2} disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
              <button type="button" className={btn2} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>Move down</button>
              <button type="button" className={btn2} disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>Remove</button>
            </div>
          </li>
        ))}
      </ol>
      {msg && <Notice>{msg}</Notice>}
      <div className="flex gap-2">
        <button type="button" className={btn2} disabled={steps.length >= 8} onClick={() => setSteps([...steps, { id: `s${Date.now()}`, name: "New step", who: "Approver", assignee: approvers[0] ? [approvers[0].id] : "authority", condition: "always", needsDoc: false }])}>Add Step</button>
        <button type="button" className={btn} onClick={save}>Save Flow</button>
      </div>
    </div>
  );
}
