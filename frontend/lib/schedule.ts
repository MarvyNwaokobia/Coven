/** Repeating reminders. Shared by the API and screens, so it is safe in the browser. */
export interface Scheduled {
  id: string;
  name: string;
  to: string | null;
  amount: number | null;
  category: string | null;
  every: "week" | "month";
  /** YYYY-MM-DD */
  nextDate: string;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The turn after `date`. A monthly one keeps its day, or the month's last day when that is shorter. */
export function following(date: string, every: Scheduled["every"], dayOfMonth: number): string {
  const [y, m, d] = date.split("-").map(Number);
  if (every === "week") return iso(Date.UTC(y, m - 1, d + 7));
  const length = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m, Math.min(dayOfMonth, length)));
}

/** Days from `today` to `date`; negative when it has passed. */
export const daysUntil = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

export function dueLabel(days: number): string {
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} late`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `In ${days} days`;
}
