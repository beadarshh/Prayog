"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AuthLayout from "@/components/auth/AuthLayout";
import { DEMO_LOGINS } from "../data";
import { PAN_RE } from "../logic";
import { change, resetDemo, signIn } from "../store";
import { Field, Notice, btn, btn2, input } from "./common";

export function Login() {
  const router = useRouter();
  return (
    <AuthLayout title="Login" subtitle="Demo sign-in. Select a role. No password is required.">
      <div className="space-y-2">
        {DEMO_LOGINS.map((l) => (
          <button key={l.role} type="button" className={`${btn} w-full`} onClick={() => (signIn(l.userId), router.push(l.role === "superadmin" ? "/app/super-admin" : "/app/dashboard"))}>
            Sign in as {l.label}
          </button>
        ))}
        <button type="button" className={`${btn2} w-full`} onClick={() => (resetDemo(), signIn(null))}>Reset demo data</button>
      </div>
    </AuthLayout>
  );
}

export function Register() {
  const router = useRouter();
  const [f, setF] = useState({ org: "", pan: "", name: "", email: "", mobile: "" });
  const [error, setError] = useState<string | null>(null);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const id = `u${Date.now()}`;
    const err = change((d) => {
      if (!f.org.trim() || !f.name.trim()) throw new Error("Organisation name and contact name are required.");
      if (!PAN_RE.test(f.pan)) throw new Error("PAN must be 10 characters, for example AABCS2345B.");
      if (!/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Enter a valid email address.");
      if (!/^\d{10}$/.test(f.mobile)) throw new Error("Mobile number must have 10 digits.");
      if (d.orgs.some((o) => o.pan === f.pan)) throw new Error("An organisation with this PAN is already registered.");
      d.orgs.push({ id: `o-${id}`, name: f.org.trim(), pan: f.pan, gstin: "", address: "", authorisedPerson: f.name, email: f.email, phone: f.mobile, website: "", documents: [], kind: "applicant" });
      d.users.push({ id, name: f.name.trim(), email: f.email, mobile: f.mobile, designation: "", role: "applicant", orgId: `o-${id}`, active: true });
    }, { user: f.name, action: "Registered organisation", value: f.org });
    if (err) return setError(err);
    signIn(id);
    router.push("/app/dashboard");
  }
  const labels = { org: "Organisation name", pan: "PAN", name: "Contact name", email: "Email", mobile: "Mobile number" };
  return (
    <AuthLayout title="Organisation Registration" subtitle="Organisation applying for Test Sites">
      <form onSubmit={submit} className="space-y-3">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <Field key={k} label={labels[k]}>
            <input className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: k === "pan" ? e.target.value.toUpperCase() : e.target.value })} />
          </Field>
        ))}
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" className={`${btn} w-full`}>Register</button>
      </form>
    </AuthLayout>
  );
}
