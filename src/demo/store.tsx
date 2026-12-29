"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { DemoData, User } from "./data";
import { act, type Result } from "./server/actions";
import type { Commands } from "./server/commands";

// The data of this page load, read from the database for the signed-in user (server/load.ts). After a change the
// server sends it again, so the screens never keep a copy of their own.
const Store = createContext<{ data: DemoData; userId: string | null } | null>(null);

// How many changes are on their way to the server.
let pending = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
const count = (by: number) => {
  pending += by;
  listeners.forEach((listener) => listener());
};

export function DataProvider({ data, userId, children }: { data: DemoData; userId: string | null; children: ReactNode }) {
  const saving = useSyncExternalStore(subscribe, () => pending > 0, () => false);
  return (
    <Store.Provider value={{ data, userId }}>
      {children}
      {saving && (
        // Covers the page while saving, so the same button is not pressed twice.
        <div className="fixed inset-0 z-[1000] flex cursor-wait items-end justify-end p-4">
          <p role="status" className="rounded border border-line bg-surface-raised px-4 py-2 text-sm font-semibold shadow">Saving…</p>
        </div>
      )}
    </Store.Provider>
  );
}

export const useData = () => useContext(Store)!.data;
export const useReady = () => true;

export function useUser(): User | null {
  const { data, userId } = useContext(Store)!;
  return data.users.find((u) => u.id === userId) ?? null;
}

// Asks the server to make one change. The result carries the reason when it is refused.
export async function run<K extends keyof Commands>(name: K, args: Commands[K]): Promise<Result> {
  count(1);
  try {
    return await act(name, args);
  } finally {
    count(-1);
  }
}
