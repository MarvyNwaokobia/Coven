"use client";

import { useEffect } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { budgetState, thisMonth, type Budget } from "@/lib/budgets";
import { categoryLabel } from "@/lib/categories";
import { useCached } from "@/lib/useCached";

/** The way into Your month from Home. It speaks up when a limit is close or passed. */
export default function MonthCard({ userId }: { userId?: string }) {
  const [budgets, setBudgets] = useCached<Budget[]>("month-budgets", []);
  useEffect(() => {
    if (!userId) return;
    api<{ budgets?: Budget[] }>(`/api/tracking?${thisMonth().query}`).then((m) => setBudgets(m.budgets ?? [])).catch(() => {});
  }, [userId, setBudgets]);

  const worst = budgets
    .map((b) => ({ name: categoryLabel(b.category), ...budgetState(b) }))
    .filter((b) => b.level !== "ok")
    .sort((a, b) => b.percent - a.percent)[0];

  return (
    <Link href="/tracking" className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-e1">
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">Your month</span>
        <span className={`block text-xs ${worst ? `font-semibold ${worst.level === "over" ? "text-neg" : "text-warn"}` : "text-ink-mute"}`}>
          {!worst ? "What came in, and where it went" : worst.level === "over" ? `${worst.name} is over its limit` : `${worst.name} is at ${worst.percent}% of its limit`}
        </span>
      </span>
      <span className="shrink-0 text-xs font-bold text-accent">See it</span>
    </Link>
  );
}
