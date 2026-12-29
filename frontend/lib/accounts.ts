/** Shared types for accounts: named pots that split up the money in a wallet. */

export type AutoType = "none" | "percent" | "fixed";
export type EntryType = "add" | "auto" | "take" | "move" | "spend";

export interface AccountEntry {
  id: string;
  amount: number;
  type: EntryType;
  at: string;
  /** What the account held just after this entry. */
  after: number;
}

/** How often auto-add can run. The quick one is for testing on a developer's computer. */
export const SCHEDULE_EVERY = [
  { id: "day", label: "Every day", each: "every day", seconds: 86400 },
  { id: "week", label: "Every week", each: "every week", seconds: 7 * 86400 },
  { id: "month", label: "Every month", each: "every month", seconds: 30 * 86400 },
  { id: "3m", label: "Every 3 minutes (testing)", each: "every 3 minutes", seconds: 180 },
] as const;
export type ScheduleEvery = (typeof SCHEDULE_EVERY)[number]["id"];
export function scheduleChoices() {
  return SCHEDULE_EVERY.filter((e) => e.id !== "3m" || process.env.NODE_ENV === "development");
}

export interface Schedule {
  amount: number;
  every: ScheduleEvery;
  /** The account it comes from; null is Main. */
  fromId: string | null;
  /** Null runs until stopped. */
  times: number | null;
  paused?: boolean;
}

export interface Account {
  id: string;
  name: string;
  balance: number;
  autoType: AutoType;
  autoValue: number;
  spentThisMonth: number;
  addedThisMonth: number;
  recent: AccountEntry[];
  schedule?: Schedule | null;
}

export interface AccountsSummary {
  /** False until the accounts tables exist on this deployment. */
  available: boolean;
  accounts: Account[];
  /** USDC in the wallet. */
  wallet: number;
  /** Wallet money not put into any account. Negative when the accounts hold more than the wallet. */
  unassigned: number;
}

export const ACCOUNT_SUGGESTIONS = ["Flex", "Emergency", "Family", "Friends", "Bills", "Food"];
export const MAX_ACCOUNTS = 12;
/** Where money for locks and goals comes from unless another account is picked. Built in, like Main. */
export const SAVINGS_ACCOUNT = "Savings";
export const isSavingsAccount = (account: { name: string }) => account.name.toLowerCase() === SAVINGS_ACCOUNT.toLowerCase();
/** Everyone starts with these, empty and filled by hand. */
export const STARTER_ACCOUNTS = [SAVINGS_ACCOUNT, "Flex", "Emergency", "Family", "Friends"];

export const ENTRY_LABELS: Record<EntryType, string> = {
  add: "You added",
  auto: "Money in",
  take: "You took out",
  move: "Moved",
  spend: "Paid out",
};

export function ruleLabel(account: Pick<Account, "autoType" | "autoValue" | "schedule">, hidden = false): string {
  if (account.schedule?.paused) return "Auto-add is paused";
  if (account.schedule) {
    const each = SCHEDULE_EVERY.find((e) => e.id === account.schedule!.every)?.each ?? "regularly";
    return hidden ? `Gets a set amount ${each}` : `Gets $${account.schedule.amount.toFixed(2)} ${each}`;
  }
  if (account.autoType === "percent") return `Gets ${account.autoValue}% of money in`;
  if (account.autoType === "fixed") return hidden ? "Gets a set amount of money in" : `Gets $${account.autoValue.toFixed(2)} of money in`;
  return "You fill it yourself";
}
