"use client";

import { useState, useTransition } from "react";
import AuthLayout from "@/components/auth/AuthLayout";
import { DEMO_LOGINS } from "../data";
import { login, register } from "../server/actions";
import { Busy, Field, Notice, btn, btn2, input } from "./common";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Stays true until the dashboard is on screen, not only until the server answers.
  const [busy, start] = useTransition();
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await login(email, password);
      if (r?.error) setError(r.error);
    });
  }
  return (
    <AuthLayout title="Login" subtitle="Sign in with registered email and password.">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email"><input type="email" required autoComplete="username" className={input} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={busy} className={`${btn} w-full`}>Login</button>
      </form>
      {busy && <Busy label="Signing in…" />}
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
  const [f, setF] = useState({ org: "", pan: "", name: "", email: "", mobile: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await register(f);
      if (r?.error) setError(r.error);
      else if (r?.value === "confirm") setError("A confirmation link has been sent to the email address. Open it, then sign in.");
    });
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
        <button type="submit" disabled={busy} className={`${btn} w-full`}>Register</button>
      </form>
      {busy && <Busy label="Creating the account…" />}
    </AuthLayout>
  );
}
