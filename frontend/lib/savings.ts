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

export type SavingsAction = {
  /** The account the money leaves, or returns to. Null is Main; absent leaves accounts alone. */
  accountId?: string | null;
} & (
  | { action: "deposit"; positionId: number; amountUsdc: string }
  | { action: "withdraw"; positionId: number; amountUsdc: string }
  | { action: "break-lock"; positionId: number }
  | { action: "open-lock"; duration: string; amountUsdc: string; name: string }
  | { action: "open-target"; goalUsdc: string; targetDate: string; amountUsdc: string; name: string }
);
