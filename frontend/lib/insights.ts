/** The arithmetic behind Your month. No imports, so the server, the browser and tests share it. */

export interface MonthTotal {
  /** '2026-12' */
  month: string;
  in: number;
  out: number;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** The `count` months ending at `month`, oldest first. */
export function monthsEnding(month: string, count: number): string[] {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - count + i, 1)).toISOString().slice(0, 7));
}

export const daysIn = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** The date on the user's own calendar; `offset` is what getTimezoneOffset() gives, in minutes. */
export const localDate = (at: string, offset: number) => new Date(Date.parse(at) - offset * 60_000).toISOString().slice(0, 10);

/** What was spent on each day of `month`, the first of the month first. */
export function dailyTotals(spending: { at: string; amount: number }[], month: string, offset: number): number[] {
  const days = new Array<number>(daysIn(month)).fill(0);
  for (const s of spending) {
    const date = localDate(s.at, offset);
    if (date.startsWith(month)) days[Number(date.slice(8)) - 1] = round(days[Number(date.slice(8)) - 1] + s.amount);
  }
  return days;
}

export function running(days: number[]): number[] {
  let sum = 0;
  return days.map((d) => (sum = round(sum + d)));
}

/**
 * Spending so far against the same days of the month before. `day` is today's date in this month,
 * or the month's length once it is over. Null when there was nothing to compare with.
 */
export function comparedWith(days: number[], before: number[], day: number) {
  const now = running(days.slice(0, day)).at(-1) ?? 0;
  // A month that is over is compared whole, even when the one before had more days.
  const then = running(day >= days.length ? before : before.slice(0, day)).at(-1) ?? 0;
  if (!then) return null;
  return { then, percent: Math.round((Math.abs(now - then) / then) * 100), more: now > then };
}

/** Where the month is heading at this pace. Too early to say in the first week. */
export function projected(spent: number, day: number, length: number): number | null {
  if (day < 7 || day >= length || !spent) return null;
  return round((spent / day) * length);
}

/** What can be spent each remaining day, today included, and still stay within what is left. */
export const perDay = (left: number, day: number, length: number) => round(left / Math.max(1, length - day + 1));
