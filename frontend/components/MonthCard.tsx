"use client";

import { useEffect } from "react";
import Link from "next/link";
import Private, { EyeToggle } from "@/components/Private";
import { ChevronRightIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { budgetState, thisMonth } from "@/lib/budgets";
import { categoryColor, NEUTRAL } from "@/lib/chartColors";
import { categoryLabel } from "@/lib/categories";
import { formatUSDC } from "@/lib/format";
import { useCached } from "@/lib/useCached";
import type { Month } from "@/lib/tracking-types";

/** This month at a glance on Home, and the way into Your month. */
export default function MonthCard({ userId }: { userId?: string }) {
  const [data, setData] = useCached<Month | null>("month-glance", null);
  useEffect(() => {
    if (!userId) return;
    api<Month>(`/api/tracking?${thisMonth().query}`).then(setData).catch(() => {});
  }, [userId, setData]);

  const groups = data?.byCategory ?? [];
  const total = groups.reduce((sum, g) => sum + g.amount, 0);
  const worst = (data?.budgets ?? [])
    .map((b) => ({ name: categoryLabel(b.category), ...budgetState(b) }))
    .filter((b) => b.level !== "ok")
    .sort((a, b) => b.percent - a.percent)[0];
  const top = groups.slice(0, 3);
  const rest = total - top.reduce((sum, g) => sum + g.amount, 0);
  const parts = [
    ...top.map((g) => ({ id: g.id, label: g.label, amount: g.amount, color: categoryColor(g.id) })),
    ...(rest > 0.000001 ? [{ id: "rest", label: "Other things", amount: rest, color: NEUTRAL }] : []),
  ];
  const month = new Date().toLocaleDateString(undefined, { month: "long" });

  return (
    <div className="relative">
    <div className="rounded-3xl bg-surface shadow-e1">
    <Link href="/tracking" className="block p-4 transition-[scale] duration-150 active:scale-[0.99]">
      <span className="block pr-12">
        <span className="block">
          <span className="flex items-center gap-1 text-xs text-ink-mute">
            Spent in {month}
            <ChevronRightIcon aria-hidden className="h-3.5 w-3.5 text-accent" />
          </span>
          <span className="amount mt-0.5 block text-2xl font-extrabold text-ink">
            <Private scope="history">{formatUSDC(data?.moneyOut ?? 0)}</Private>
          </span>
        </span>
      </span>
      <span className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-2">
        {parts.map((p) => (
          <span key={p.id} style={{ width: `${(p.amount / total) * 100}%`, background: p.color }} />
        ))}
      </span>
      {parts.length > 0 ? (
        <span className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
          {parts.map((p) => (
            <span key={p.id} className="flex items-center gap-1.5 text-xs text-ink-soft">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.label} {Math.round((p.amount / total) * 100)}%
            </span>
          ))}
        </span>
      ) : (
        <span className="mt-2 block text-xs text-ink-mute">See your charts, limits and where money goes</span>
      )}
      {worst && (
        <span className={`mt-3 block rounded-2xl px-3 py-2 text-xs font-semibold ${worst.level === "over" ? "bg-neg-soft text-neg" : "bg-warn-soft text-warn"}`}>
          {worst.level === "over" ? `${worst.name} is over its limit` : `${worst.name} is at ${worst.percent}% of its limit`}
        </span>
      )}
    </Link>
    {data?.cashAvailable && (
      <Link href="/tracking?log=1" className="flex min-h-11 items-center justify-center border-t border-line text-sm font-bold text-accent">
        + Log cash spent
      </Link>
    )}
    </div>
    <EyeToggle scope="history" className="absolute right-2 top-2 text-ink" />
    </div>
  );
}
