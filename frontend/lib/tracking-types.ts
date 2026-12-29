/** Shared by the tracking API and screen, so it is safe in the browser. */
import type { Budget } from "@/lib/budgets";
import type { MonthTotal } from "@/lib/insights";

export interface SpendingItem {
  /** The payment or cash out. */
  ref: string;
  at: string;
  title: string;
  amount: number;
  /** A category id, or "none". */
  category: string;
  /** What the user typed for "Other". */
  detail?: string;
  /** The account it was paid from; "Main" when none. */
  account: string;
  /** Whether a category can be chosen for it. */
  canSort: boolean;
  /** Set for cash the user wrote down, with what they typed. */
  cash?: { amount: number; currency: string; note: string };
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
  /** Everything spent, the cash written down included. */
  moneyOut: number;
  /** Put into locks and goals this month, less what was taken back. */
  saved?: number;
  /** The part of moneyOut that was cash. */
  cash: number;
  /** False before the database has the cash table. */
  cashAvailable: boolean;
  byCategory: Group[];
  byAccount: Group[];
  spending: SpendingItem[];
  /** Monthly limits, when a month was asked for. */
  budgets: Budget[];
  /** The names money can be paid from: Main, then each account in the order it was made. */
  accounts: string[];
  /** The six months ending at the one asked for, oldest first. */
  trend: MonthTotal[];
  /** Spent on each day of the month asked for, and of the month before. */
  daily: number[];
  dailyBefore: number[];
  /** Last month's spending by day of the month and category, to see what went up or down. */
  before: { day: number; category: string; amount: number }[];
}
