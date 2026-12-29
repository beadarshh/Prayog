"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AuthLayout from "@/components/auth/AuthLayout";
import { DEMO_LOGINS } from "../data";
import { login, register } from "../server/actions";
import { Field, Notice, btn, btn2, input } from "./common";

export function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await login(email, password);
    setBusy(false);
    if (r.error) return setError(r.error);
    router.push(r.value === "super_admin" ? "/app/super-admin" : "/app/dashboard");
  }
  return (
    <AuthLayout title="Login" subtitle="Sign in with registered email and password.">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email"><input type="email" required autoComplete="username" className={input} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={busy} className={`${btn} w-full`}>Login</button>
      </form>
      <div className="mt-6">
        <p className="text-sm font-semibold">Demo accounts</p>
        <p className="text-xs text-muted">Select a role to fill in its email. The password is given by the organiser.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO_LOGINS.map((l) => (
            <button key={l.role} type="button" className={btn2} onClick={() => (setEmail(l.email), setError(null))}>{l.label}</button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}

export function Register() {
  const router = useRouter();
  const [f, setF] = useState({ org: "", pan: "", name: "", email: "", mobile: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await register(f);
    if (r.error) return setError(r.error);
    if (r.value === "confirm") return setError("A confirmation link has been sent to the email address. Open it, then sign in.");
    router.push("/app/dashboard");
  }
  const labels = { org: "Organisation name", pan: "PAN", name: "Contact name", email: "Email", mobile: "Mobile number", password: "Password (at least 8 characters)" };
  return (
    <AuthLayout title="Organisation Registration" subtitle="Organisation applying for Test Sites">
      <form onSubmit={submit} className="space-y-3">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <Field key={k} label={labels[k]}>
            <input type={k === "password" ? "password" : "text"} className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: k === "pan" ? e.target.value.toUpperCase() : e.target.value })} />
          </Field>
        ))}
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" className={`${btn} w-full`}>Register</button>
      </form>
    </AuthLayout>
  );
}
