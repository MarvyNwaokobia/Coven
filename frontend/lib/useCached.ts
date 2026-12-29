"use client";

import { useCallback, useEffect, useLayoutEffect, useState, type Dispatch, type SetStateAction } from "react";

/**
 * Like useState, but the value is remembered between visits, so a page draws straight away with what
 * it showed last while fresh figures load. Kept on this device and cleared on sign-out.
 */
const PREFIX = "coven.cache.";
const memory = new Map<string, unknown>();

function stored(key: string): unknown {
  if (memory.has(key)) return memory.get(key);
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + key) ?? "null");
    if (value !== null) memory.set(key, value);
    return value ?? undefined;
  } catch {
    return undefined;
  }
}

function keep(key: string, value: unknown) {
  if (value === null || value === undefined) return;
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: it is still remembered until the app closes.
  }
}

export function clearCache() {
  memory.clear();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {}
}

/** If someone else has signed in on this device, forget what was kept for the last person. */
export function claimCache(userId: string) {
  try {
    const owner = localStorage.getItem("coven.cache-owner");
    if (owner && owner !== userId) clearCache();
    localStorage.setItem("coven.cache-owner", userId);
  } catch {}
}

// The server has no storage, and warns about layout effects.
export const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useCached<T>(key: string, empty: T): [T, Dispatch<SetStateAction<T>>] {
  // Moving between pages finds it in memory at once. The first load must match the server, so storage is read just before paint.
  const [state, setState] = useState<{ key: string; value: T }>(() => ({
    key,
    value: memory.has(key) ? (memory.get(key) as T) : empty,
  }));

  useBeforePaint(() => {
    const found = stored(key) as T | undefined;
    setState({ key, value: found ?? empty });
    // `empty` is only a starting value; a new one each render must not reset anything.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      setState((s) => {
        const before = s.key === key ? s.value : ((stored(key) as T | undefined) ?? empty);
        const value = typeof next === "function" ? (next as (v: T) => T)(before) : next;
        keep(key, value);
        return { key, value };
      });
    },
    [key] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const value = state.key === key ? state.value : ((memory.get(key) as T | undefined) ?? empty);
  return [value, set];
}
