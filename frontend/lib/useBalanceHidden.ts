"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "coven.balance-hidden";

// One choice for the whole app: every eye button and every balance on screen follows it at once.
const listeners = new Set<() => void>();
let choice: boolean | null = null; // kept in memory so it still works where storage is blocked

function read(): boolean {
  if (choice === null) {
    try {
      choice = localStorage.getItem(KEY) === "1";
    } catch {
      choice = false;
    }
  }
  return choice;
}

function subscribe(listener: () => void) {
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    choice = e.newValue === "1";
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Whether the user has chosen to hide their balances, remembered on this device. Before the saved
 * choice can be read it reports hidden, so a balance the user hid is never flashed on screen.
 */
export function useBalanceHidden(): [hidden: boolean, toggle: () => void] {
  const hidden = useSyncExternalStore(subscribe, read, () => true);

  const toggle = useCallback(() => {
    choice = !read();
    try {
      if (choice) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
    listeners.forEach((l) => l());
  }, []);

  return [hidden, toggle];
}
