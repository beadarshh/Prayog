"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authClient } from "./auth";
import type { Commands } from "./commands";
import { UploadRefused, saveFile } from "./files";

export type Result = { error?: string; value?: string };
type Client = Awaited<ReturnType<typeof authClient>>;

function explain(e: { code?: string; message?: string }) {
  if (e.code === "P0001") return e.message!; // a rule refused it, and says why
  if (e.code === "23P01") return "An item is no longer available for this slot.";
  if (e.code === "23505") return "This record already exists.";
  if (e.code === "42501") return "Sign in first.";
  console.error(e.code, e.message);
  return "The change could not be saved.";
}

const call = async (supabase: Client, name: string, a: unknown): Promise<Result> => {
  const { data, error } = await supabase.rpc("prayog_act", { name, a });
  return error ? { error: explain(error) } : { value: data ?? undefined };
};

// Files are uploaded first; the database then records their paths.
async function upload(name: keyof Commands, args: unknown): Promise<unknown> {
  if (name === "decide") {
    const a = args as Commands["decide"];
    return { ...a, document: await saveFile(`bookings/${a.ref}`, a.document, true) };
  }
  if (name === "uploadDoc") {
    const a = args as Commands["uploadDoc"];
    return { ...a, file: await saveFile(`documents/${a.siteCode || a.docId}`, a.file) };
  }
  if (name === "saveSite") {
    const { code, patch } = args as Commands["saveSite"];
    const folder = `sites/${code}`;
    // A cleared field must arrive as null: an undefined one would be left out of the request.
    const p: Record<string, unknown> = Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, value ?? null]));
    if (patch.collaborator) p.collaborator = { ...patch.collaborator, logo: await saveFile(folder, patch.collaborator.logo) };
    if (patch.photos) p.photos = await Promise.all(patch.photos.map(async (photo) => (await saveFile(folder, photo)) ?? ""));
    if (patch.siteMap) p.siteMap = await saveFile(folder, patch.siteMap);
    return { code, patch: p };
  }
  if (name === "saveOrganisation") {
    const a = args as Commands["saveOrganisation"];
    const { data } = await (await authClient()).rpc("prayog_load");
    const folder = `organisations/${data?.users?.find((u: { id: string }) => u.id === data.me)?.org_id}`;
    const documents = await Promise.all(
      (a.documents ?? []).map(async (d) => ({ name: d.name, path: await saveFile(folder, d.data, true), type: d.data.slice(5, d.data.indexOf(";")), size: Math.floor((d.data.length * 3) / 4) })),
    );
    return { ...a, logo: await saveFile(folder, a.logo), documents };
  }
  return args;
}

// The one entry point for changes. The database checks what the signed-in user may do.
export async function act(name: keyof Commands, args: unknown): Promise<Result> {
  const supabase = await authClient();
  let result: Result;
  try {
    result = await call(supabase, name, await upload(name, args));
  } catch (e) {
    if (!(e instanceof UploadRefused)) throw e;
    return { error: e.message };
  }
  if (result.error) return result;
  if (name === "updateProfile") {
    // Supabase Auth changes the sign-in email, after the new address is confirmed.
    const email = (args as Commands["updateProfile"]).email.trim().toLowerCase();
    const { data } = await supabase.auth.getUser();
    if (data.user && email !== data.user.email) {
      const { error } = await supabase.auth.updateUser({ email });
      if (error) result = { error: "Saved, but the email address could not be changed." };
      else result = { value: "Saved. To change the email, open the link sent to it." };
    }
  }
  revalidatePath("/", "layout");
  return result;
}

// Signs the current session into Prayog, finishing a registration that was waiting for email confirmation.
// On success it redirects, so the next page comes back in the same response.
async function enter(supabase: Client): Promise<Result> {
  let result = await call(supabase, "signedIn", {});
  if (result.error) {
    const { data } = await supabase.auth.getUser();
    const waiting = data.user?.user_metadata?.prayog;
    if (waiting) {
      const registered = await call(supabase, "register", waiting);
      result = registered.error ? registered : await call(supabase, "signedIn", {});
    } else result = { error: "This account has no access to Prayog." };
    if (result.error) await supabase.auth.signOut({ scope: "local" });
  }
  revalidatePath("/", "layout");
  if (result.error) return result;
  redirect(result.value === "super_admin" ? "/app/super-admin" : "/app/dashboard");
}

export async function login(email: string, password: string): Promise<Result> {
  const supabase = await authClient();
  const { error } = await supabase.auth.signInWithPassword({ email: String(email).trim().toLowerCase(), password: String(password) });
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirm the email address first, using the link sent to it." : "The email or password is not correct." };
  return enter(supabase);
}

export async function logout() {
  await (await authClient()).auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function changePassword(current: string, next: string): Promise<Result> {
  if (String(next).length < 8) return { error: "The new password must have at least 8 characters." };
  const supabase = await authClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return { error: "Sign in first." };
  // The current password is asked for, so an open screen alone is not enough to take over the account.
  if ((await supabase.auth.signInWithPassword({ email: data.user.email, password: String(current) })).error) return { error: "The current password is not correct." };
  const { error } = await supabase.auth.updateUser({ password: String(next) });
  if (error) return { error: error.code === "same_password" ? "The new password must differ from the current one." : "The password could not be changed." };
  return { value: "Password changed." };
}

export async function register(form: { org: string; pan: string; name: string; email: string; mobile: string; password: string }): Promise<Result> {
  const email = form.email.trim().toLowerCase();
  const details = { org: form.org.trim(), pan: form.pan.trim().toUpperCase(), name: form.name.trim(), mobile: form.mobile };
  if (!details.org || !details.name) return { error: "Organisation name and contact name are required." };
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(details.pan)) return { error: "PAN must be 10 characters, for example AABCS2345B." };
  if (!/^\d{10}$/.test(details.mobile)) return { error: "Mobile number must have 10 digits." };
  if (form.password.length < 8) return { error: "The password must have at least 8 characters." };
  const supabase = await authClient();
  const { data, error } = await supabase.auth.signUp({ email, password: form.password, options: { data: { prayog: details } } });
  // An account may already exist from an earlier attempt, so the same email and password are tried as a sign-in.
  if (!data.session && (await supabase.auth.signInWithPassword({ email, password: form.password })).error) {
    if (error) return { error: error.status === 429 ? "Too many attempts. Try again later." : "The account could not be created." };
    return { value: "confirm" };
  }
  const registered = await call(supabase, "register", details);
  if (registered.error && registered.error !== "This account is already registered.") return registered;
  return enter(supabase);
}
