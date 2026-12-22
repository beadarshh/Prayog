"use client";

import { useSyncExternalStore } from "react";
import { seed, type DemoData, type User } from "./data";

const KEY = "prayog-demo-data";
const USER_KEY = "prayog-demo-user";

let cache: DemoData | null = null;
let userCache: string | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function read(): DemoData {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DemoData;
  } catch {}
  return seed;
}
function readUser(): string | null {
  try {
    return window.localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = () => {
    cache = null;
    userCache = undefined;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export const useData = () => useSyncExternalStore(subscribe, () => (cache ??= read()), () => seed);
const useUserId = () => useSyncExternalStore(subscribe, () => (userCache === undefined ? (userCache = readUser()) : userCache), () => null);
// False while the server-rendered page is being taken over, so signed-in pages do not flash "sign in".
export const useReady = () => useSyncExternalStore(subscribe, () => true, () => false);

export function useUser(): User | null {
  const data = useData();
  const id = useUserId();
  return data.users.find((u) => u.id === id && u.active) ?? null;
}

export function signIn(id: string | null) {
  userCache = id;
  try {
    if (id) window.localStorage.setItem(USER_KEY, id);
    else window.localStorage.removeItem(USER_KEY);
  } catch {}
  emit();
}

// Applies a change to a copy of the data. A thrown error leaves the data as it was and is returned as a message.
export function change(fn: (draft: DemoData) => void, log?: { user: string; action: string; old?: string; value?: string }): string | null {
  const draft = structuredClone(read() === seed ? (cache ?? seed) : read());
  try {
    fn(draft);
  } catch (e) {
    return e instanceof Error ? e.message : "The change could not be saved.";
  }
  if (log) draft.log.unshift({ at: new Date().toISOString(), user: log.user, action: log.action, old: log.old ?? "", value: log.value ?? "" });
  cache = draft;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {}
  emit();
  return null;
}

export function resetDemo() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
  cache = seed;
  emit();
}
