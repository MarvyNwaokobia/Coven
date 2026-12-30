export interface Owed {
  kind: "request" | "split" | "invoice";
  /** The request, split or invoice. */
  id: string;
  personId: string;
  username: string;
  avatar: string | null;
  amount: number;
  /** An invoice priced in a local currency; amount is then an estimate in USDC. */
  local?: { currency: string; total: number };
  what: string | null;
  at: string;
  circleId: string | null;
  /** A split past its deadline can no longer be paid into. */
  late: boolean;
  /** An invoice past its due date. It can still be paid. */
  overdue?: boolean;
  /** A split whose money is held by the contract until everyone pays. */
  escrow?: boolean;
  /** When you last reminded them, if within the past day. */
  remindedAt: string | null;
  /** Whether you have paid each other before. */
  known: boolean;
  warnings: { text: string; strong: boolean }[];
}

export interface OwedSummary {
  toYou: Owed[];
  byYou: Owed[];
}

export const owedTotal = (list: Owed[]) => list.reduce((sum, o) => sum + o.amount, 0);
