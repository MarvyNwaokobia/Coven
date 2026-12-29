/** Shared by the savings API and screens: no imports, so it is safe in the browser. */

export type SavingsKind = "flex" | "lock" | "target";

export interface SavingsPosition {
  /** The contract's position id. 0 is always Flex. */
  id: number;
  kind: SavingsKind;
  name: string;
  balance: number;
  /** Target only. */
  goal: number | null;
  /** Lock: when it unlocks. Target: the date aimed for. Unix seconds. */
  date: number | null;
  /** True while a lock has not reached its date. */
  locked: boolean;
  /** When it was opened, if Coven recorded it. */
  openedAt?: string | null;
  /** The standing instruction to save into this plan, if there is one. */
  autoSave?: { amount: number; every: string; turnsLeft: number; paused?: boolean } | null;
}

/** How often auto-save can run, and how many times it can be set up for. */
export const AUTO_SAVE_EVERY = [
  { id: "1w", label: "Every week", each: "every week", seconds: 7 * 86400, times: [3, 4, 5, 6, 12, 26], max: 104 },
  { id: "1mo", label: "Every month", each: "every month", seconds: 30 * 86400, times: [3, 5, 6, 12], max: 36 },
  // Testing, on a developer's computer only. The contract's shortest period is an hour, so it is told to
  // allow every turn within one hour, and the server leaves 3 minutes between them. `seconds` only
  // tells this choice apart in the database.
  { id: "3m", label: "Every 3 minutes (testing)", each: "every 3 minutes", seconds: 3780, times: [3, 5, 6, 10], max: 20, quick: { gap: 180, period: 3600 } },
] as const;

/** True when auto-save can be set up to run this many times. */
export function timesAllowed(every: (typeof AUTO_SAVE_EVERY)[number], times: unknown): times is number {
  return typeof times === "number" && Number.isInteger(times) && times >= 1 && times <= every.max;
}

/** The longest the contract will lock money for. */
export const MAX_LOCK_DAYS = 365;

/** The units a lock length of one's own can be given in. */
export const LOCK_UNITS = [
  { id: "days", days: 1 },
  { id: "weeks", days: 7 },
  { id: "months", days: 30 },
] as const;

/** The choices on offer here. The quick one never leaves development. */
export function autoSaveChoices() {
  return AUTO_SAVE_EVERY.filter((e) => !("quick" in e) || process.env.NODE_ENV === "development");
}

/** What the contract is told: how much in each period, and how long a period is. */
export function autoSaveRuleOf(every: (typeof AUTO_SAVE_EVERY)[number], amount: bigint, times: number) {
  return "quick" in every ? { max: amount * BigInt(times), period: every.quick.period } : { max: amount, period: every.seconds };
}

export const BREAK_PENALTY_PERCENT = 2;

export const LOCK_DURATIONS = [
  { id: "10m", label: "10 minutes (testing)", seconds: 10 * 60, demoRate: 0 },
  { id: "1mo", label: "1 month", seconds: 30 * 86400, demoRate: 6 },
  { id: "3mo", label: "3 months", seconds: 90 * 86400, demoRate: 8 },
  { id: "6mo", label: "6 months", seconds: 180 * 86400, demoRate: 10 },
  { id: "12mo", label: "12 months", seconds: 365 * 86400, demoRate: 12 },
] as const;

/** Illustrative yearly rates for the testnet demo. Nothing is earned or paid. */
export const DEMO_RATES = { flex: 4, target: 5 } as const;

/** The example yearly rate of a lock or target. A lock's follows how long it was locked for. */
export function demoRateOf(p: SavingsPosition): number {
  if (p.kind !== "lock") return p.kind === "target" ? DEMO_RATES.target : DEMO_RATES.flex;
  const length = p.openedAt && p.date ? p.date - Date.parse(p.openedAt) / 1000 : null;
  if (length === null) return LOCK_DURATIONS[1].demoRate;
  return LOCK_DURATIONS.reduce((best, d) => (Math.abs(d.seconds - length) < Math.abs(best.seconds - length) ? d : best)).demoRate;
}

/** What the example rates would add in a month. A demonstration: nothing is earned or paid. */
export function demoMonthly(positions: SavingsPosition[]): number {
  return Math.round(positions.reduce((sum, p) => sum + (p.balance * demoRateOf(p)) / 100 / 12, 0) * 100) / 100;
}

export type SavingsAction = {
  /** The account the money leaves, or returns to. Null is Main; absent leaves accounts alone. */
  accountId?: string | null;
} & (
  | { action: "deposit"; positionId: number; amountUsdc: string }
  | { action: "withdraw"; positionId: number; amountUsdc: string }
  | { action: "break-lock"; positionId: number }
  | { action: "open-lock"; duration: string; /** With duration "custom". */ days?: number; amountUsdc: string; name: string }
  | { action: "open-target"; goalUsdc: string; targetDate: string; amountUsdc: string; name: string }
  | { action: "auto-save"; positionId: number; amountUsdc: string; every: string; times: number }
  | { action: "stop-auto-save"; positionId: number }
);
