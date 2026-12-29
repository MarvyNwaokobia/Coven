import { clearCache } from "./useCached";

/**
 * What Home showed last, kept on this device so it can be drawn at once while fresh figures load.
 * Payment requests are left out: an old one might already be paid. Cleared on sign-out.
 */
const KEY = "coven.home";

export interface HomeSnapshot<Balance, Estimate, Accounts, Savings> {
  userId: string;
  balance: Balance;
  estimate: Estimate;
  accounts: Accounts;
  savings: Savings;
}

export function readHome<T>(): T | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function writeHome(snapshot: unknown) {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Storage blocked or full: Home just loads the slower way.
  }
}

export function clearHome() {
  clearCache();
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
