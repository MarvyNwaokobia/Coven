"use client";

import { ChevronRightIcon } from "@/components/Icons";
import { isSavingsAccount, ruleLabel, type Account } from "@/lib/accounts";

export type AccountOption = "rename" | "rule" | "delete" | "spare";

/** What can be changed about an account, one clear row each. The Savings account only has its filling rule. */
export default function AccountOptions({ account, onPick }: { account: Account; onPick: (option: AccountOption) => void }) {
  const builtIn = isSavingsAccount(account);
  const rows: { id: AccountOption; title: string; detail: string; danger?: boolean }[] = [
    {
      id: "rule",
      title: "Auto-add money",
      detail: account.schedule
        ? `On: ${ruleLabel(account, true).replace("Gets ", "gets ")}. Tap to change.`
        : account.autoType === "none"
          ? "Off. Tap to set it up."
          : "On: when money comes in. Tap to change.",
    },
    // Savings has its own button for this, beside the others.
    ...(builtIn
      ? []
      : [{ id: "spare" as const, title: "Save when I pay", detail: account.spendSave ? "On. Tap to change." : "Off. Set a little aside each time you pay." }]),
    ...(builtIn
      ? []
      : [
          { id: "rename" as const, title: "Rename", detail: "Change what this account is called" },
          { id: "delete" as const, title: "Delete account", detail: "Its money goes back to Main", danger: true },
        ]),
  ];
  return (
    <ul className="divide-y divide-line/50 overflow-hidden rounded-2xl border border-line/40 bg-surface">
      {rows.map((r) => (
        <li key={r.id}>
          <button
            type="button"
            onClick={() => onPick(r.id)}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors duration-200 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-bold ${r.danger ? "text-neg" : "text-ink"}`}>{r.title}</span>
              <span className="block text-xs text-ink-mute">{r.detail}</span>
            </span>
            <ChevronRightIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-mute" />
          </button>
        </li>
      ))}
    </ul>
  );
}
