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

export interface Account {
  id: string;
  name: string;
  balance: number;
  autoType: AutoType;
  autoValue: number;
  spentThisMonth: number;
  addedThisMonth: number;
  recent: AccountEntry[];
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

export function ruleLabel(account: Pick<Account, "autoType" | "autoValue">, hidden = false): string {
  if (account.autoType === "percent") return `Gets ${account.autoValue}% of money in`;
  if (account.autoType === "fixed") return hidden ? "Gets a set amount of money in" : `Gets $${account.autoValue.toFixed(2)} of money in`;
  return "You fill it yourself";
}
