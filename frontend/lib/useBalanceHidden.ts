"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

const KEY = "coven.balance-hidden";

/**
 * Which figures a balance belongs to: "main", an account's id, "plans" (locks and goals) or
 * "history". Each is hidden or shown on its own.
 */
export const PrivacyScope = createContext("main");

const listeners = new Set<() => void>();
const choices = new Map<string, boolean>(); // kept in memory so it still works where storage is blocked

function read(scope: string): boolean {
  let choice = choices.get(scope);
  if (choice === undefined) {
    try {
      // The old single setting still counts for anything that has not been chosen since.
      choice = (localStorage.getItem(`${KEY}:${scope}`) ?? localStorage.getItem(KEY)) === "1";
    } catch {
      choice = false;
    }
    choices.set(scope, choice);
  }
  return choice;
}

function subscribe(listener: () => void) {
  // Another tab changed one.
  const onStorage = (e: StorageEvent) => {
    if (!e.key?.startsWith(KEY)) return;
    choices.clear();
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Hides or shows several places at once. */
export function setHidden(scopes: string[], hidden: boolean) {
  for (const scope of scopes) {
    choices.set(scope, hidden);
    try {
      // "0" is stored too, so that showing one place wins over the old single setting.
      localStorage.setItem(`${KEY}:${scope}`, hidden ? "1" : "0");
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }
  listeners.forEach((l) => l());
}

/**
 * Whether the user has hidden the balances of one place (the surrounding PrivacyScope unless one is
 * named), remembered on this device. Before the saved choice can be read it reports hidden, so a
 * balance the user hid is never flashed on screen.
 */
export function useBalanceHidden(named?: string): [hidden: boolean, toggle: () => void] {
  const around = useContext(PrivacyScope);
  const scope = named ?? around;
  const hidden = useSyncExternalStore(subscribe, () => read(scope), () => true);

  const toggle = useCallback(() => setHidden([scope], !read(scope)), [scope]);

  return [hidden, toggle];
}
