"use client";

import { accountColor } from "@/lib/chartColors";
import type { AccountsSummary } from "@/lib/accounts";

/** How the wallet is divided between Main and the accounts, as shares. */
export default function WalletSplit({ summary }: { summary: AccountsSummary }) {
  const names = ["Main", ...summary.accounts.map((a) => a.name)];
  const parts = [{ name: "Main", amount: Math.max(0, summary.unassigned) }, ...summary.accounts.map((a) => ({ name: a.name, amount: a.balance }))].filter((p) => p.amount > 0);
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  if (!total) return null;
  return (
    <section aria-label="How your wallet is divided" className="rounded-3xl bg-surface p-5 shadow-e1">
      <h2 className="text-sm font-bold text-ink">How it is divided</h2>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-2">
        {parts.map((p) => (
          <span key={p.name} style={{ width: `${(p.amount / total) * 100}%`, background: accountColor(names, p.name) }} />
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: accountColor(names, p.name) }} />
            <span className="min-w-0 flex-1 truncate font-semibold text-ink-soft">{p.name}</span>
            <span className="font-bold text-ink">{Math.round((p.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
