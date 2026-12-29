"use client";

import { useState } from "react";
import Private from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import { STATEMENT_KINDS, type StatementRow } from "@/lib/statement-types";
import type { SpendingItem } from "@/lib/tracking-types";

const FIRST = 6;
const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;

/** Every movement in the month with what the wallet held after it. Cash is listed but left the wallet alone. */
export default function MoneyTrail({ rows, cash }: { rows: StatementRow[]; cash: SpendingItem[] }) {
  const [all, setAll] = useState(false);
  const entries = [
    ...rows
      .filter((r) => r.status !== "failed")
      .map((r) => ({
        key: r.id,
        at: r.at,
        title: r.counterparty ? (r.kind === "goal_contribution" ? r.counterparty : `@${r.counterparty}`) : (r.note ?? STATEMENT_KINDS[r.kind].label),
        kind: STATEMENT_KINDS[r.kind].label,
        in: r.direction === "in",
        amount: r.amount,
        after: r.balanceAfter ?? null,
        cash: false,
      })),
    ...cash.map((c) => ({ key: c.ref, at: c.at, title: c.title, kind: "Cash", in: false, amount: c.amount, after: null, cash: true })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  if (!entries.length) return <p className="text-sm text-ink-soft">Nothing has moved this month.</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {(all ? entries : entries.slice(0, FIRST)).map((e) => (
          <li key={e.key} className="flex items-center gap-3 py-2.5">
            <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-base font-bold ${e.in ? "text-pos" : "text-ink-soft"}`}>
              {e.in ? "↓" : "↑"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink">{e.title}</span>
              <span className="block truncate text-xs text-ink-mute">
                {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {e.kind}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className={`amount block text-sm font-extrabold ${e.in ? "text-pos" : "text-ink"}`}>
                {e.in ? "+" : "−"}
                {money(e.amount)}
              </span>
              <span className="block text-xs text-ink-mute">
                {e.cash ? "wallet unchanged" : e.after === null ? " " : <>balance {money(e.after)}</>}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {entries.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-10 w-full cursor-pointer text-sm font-bold text-accent">
          {all ? "Show less" : `Show all ${entries.length}`}
        </button>
      )}
    </>
  );
}
