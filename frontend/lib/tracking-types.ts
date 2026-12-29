/** Shared by the tracking API and screen, so it is safe in the browser. */
import type { Budget } from "@/lib/budgets";

export interface SpendingItem {
  /** The payment or cash out. */
  ref: string;
  at: string;
  title: string;
  amount: number;
  /** A category id, or "none". */
  category: string;
  /** The account it was paid from; "Main" when none. */
  account: string;
  /** Whether a category can be chosen for it. */
  canSort: boolean;
}

export interface Group {
  id: string;
  label: string;
  amount: number;
}

export interface Month {
  /** False before the database has the tracking tables. */
  available: boolean;
  moneyIn: number;
  moneyOut: number;
  byCategory: Group[];
  byAccount: Group[];
  spending: SpendingItem[];
  /** Monthly limits, when a month was asked for. */
  budgets: Budget[];
}
