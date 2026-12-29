/** Monthly limits per category. They warn and never block. No imports: shared by browser and server. */

export interface Budget {
  category: string;
  limit: number;
  /** Room added for this one month. */
  extra: number;
  spent: number;
}

export const NEAR = 80;

export function budgetState(b: Budget, adding = 0) {
  const allowed = b.limit + b.extra;
  const used = Math.round((b.spent + adding) * 1e6) / 1e6;
  const percent = Math.floor((used / allowed) * 100 + 1e-9);
  const over = Math.max(0, Math.round((used - allowed) * 1e6) / 1e6);
  const level: "ok" | "near" | "over" = over > 0 ? "over" : percent >= NEAR ? "near" : "ok";
  return { allowed, used, percent, over, left: Math.max(0, Math.round((allowed - used) * 1e6) / 1e6), level };
}

/** This month on this device's calendar, as '2026-12', with the instants it starts and ends. */
export function thisMonth(now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const key = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`;
  return { key, from, to, query: `from=${from.toISOString()}&to=${to.toISOString()}&month=${key}&tz=${now.getTimezoneOffset()}` };
}
