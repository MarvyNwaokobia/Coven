"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import CategoryChips from "@/components/CategoryChips";
import Sheet from "@/components/Sheet";
import BudgetSheet, { type BudgetAction } from "@/components/BudgetSheet";
import { budgetState } from "@/lib/budgets";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, EmptyState } from "@/components/ui";
import Private, { EyeToggle } from "@/components/Private";
import { ChevronRightIcon, HistoryIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useCached } from "@/lib/useCached";
import { categoryLabel } from "@/lib/categories";
import { formatUSDC } from "@/lib/format";
import type { Month, SpendingItem } from "@/lib/tracking-types";

/** Months back from this one; 0 is this month, on this device's calendar. */
function monthAt(back: number) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const to = new Date(now.getFullYear(), now.getMonth() - back + 1, 0, 23, 59, 59, 999);
  return {
    key: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`,
    label: from.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
    query: `from=${from.toISOString()}&to=${to.toISOString()}&month=${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`,
  };
}

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;

export default function TrackingPage() {
  const { user } = useAuth();
  const [back, setBack] = useState(0);
  const [view, setView] = useState<"category" | "account">("category");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SpendingItem | null>(null);
  const [error, setError] = useState("");
  const [budgeting, setBudgeting] = useState<BudgetAction | null>(null);
  const when = monthAt(back);
  const [data, setData] = useCached<Month | null>(`tracking:${when.key}`, null);

  const load = useCallback(() => {
    if (!user) return;
    api<Month>(`/api/tracking?${when.query}`)
      .then((m) => {
        setData(m);
        setError("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your month"));
  }, [user, when.query, setData]);
  useEffect(load, [load]);

  async function sort(category: string | null) {
    const item = sorting!;
    setSorting(null);
    try {
      await api("/api/categories", { method: "PUT", json: { ref: item.ref, category } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the category");
    }
  }

  const budgets = data?.budgets ?? [];
  const spentGroups = data ? (view === "category" ? data.byCategory : data.byAccount) : [];
  // A category with a limit is listed even before anything is spent on it.
  const groups =
    view === "category"
      ? [...spentGroups, ...budgets.filter((b) => !spentGroups.some((g) => g.id === b.category)).map((b) => ({ id: b.category, label: categoryLabel(b.category), amount: 0 }))]
      : spentGroups;
  const total = groups.reduce((sum, g) => sum + g.amount, 0);
  const inGroup = (s: SpendingItem, id: string) => (view === "category" ? s.category === id : s.account === id);
  const arrow = "flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink disabled:cursor-default disabled:opacity-35";

  return (
    <AppShell title="Your month" back action={<EyeToggle scope="history" />}>
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-label="Earlier month" onClick={() => { setBack(back + 1); setOpenGroup(null); }} className={arrow}>
            <ChevronRightIcon className="h-4 w-4 rotate-180" />
          </button>
          <p className="text-sm font-bold text-ink">{when.label}</p>
          <button type="button" aria-label="Later month" disabled={back === 0} onClick={() => { setBack(back - 1); setOpenGroup(null); }} className={arrow}>
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>

        {error && <Alert>{error}</Alert>}
        {!data ? (
          !error && <PageLoader />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface p-4 shadow-e1">
                <p className="text-xs font-semibold text-ink-soft">Money in</p>
                <p className="amount mt-1 text-xl font-extrabold text-pos">{money(data.moneyIn)}</p>
              </div>
              <div className="rounded-2xl bg-surface p-4 shadow-e1">
                <p className="text-xs font-semibold text-ink-soft">Money out</p>
                <p className="amount mt-1 text-xl font-extrabold text-ink">{money(data.moneyOut)}</p>
              </div>
            </div>

            {!data.available && <Alert>Categories switch on once the database has the tracking update.</Alert>}

            <div role="group" aria-label="Group spending by" className="grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1">
              {(["category", "account"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => { setView(v); setOpenGroup(null); }}
                  className={`min-h-10 cursor-pointer rounded-full text-sm font-bold transition-colors duration-200 ${view === v ? "bg-surface text-ink shadow-e1" : "text-ink-soft"}`}
                >
                  By {v}
                </button>
              ))}
            </div>

            {groups.length === 0 ? (
              <EmptyState icon={<HistoryIcon className="h-5 w-5" />} title="Nothing spent" subtitle="What you pay out this month will show here." />
            ) : (
              <ul className="space-y-2.5">
                {groups.map((g) => {
                  const budget = view === "category" ? budgets.find((b) => b.category === g.id) : undefined;
                  const state = budget && budgetState(budget);
                  const share = state ? state.percent : total ? Math.round((g.amount / total) * 100) : 0;
                  const tone = state?.level === "over" ? "bg-neg" : state?.level === "near" ? "bg-warn" : "bg-brand";
                  return (
                  <li key={g.id} className="overflow-hidden rounded-2xl bg-surface shadow-e1">
                    <button type="button" aria-expanded={openGroup === g.id} onClick={() => setOpenGroup(openGroup === g.id ? null : g.id)} className="block w-full cursor-pointer p-4 text-left">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-bold text-ink">{g.label}</span>
                        <span className="shrink-0 text-sm text-ink-mute">
                          <span className="amount font-extrabold text-ink">{money(g.amount)}</span>
                          {state && <> of {money(state.allowed)}</>}
                        </span>
                      </span>
                      <span className="mt-2.5 flex items-center gap-2.5">
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                          <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(g.amount ? 3 : 0, share))}%` }} />
                        </span>
                        <span className="w-10 shrink-0 text-right text-xs text-ink-mute">{share}%</span>
                      </span>
                      {state && state.level !== "ok" && (
                        <span className={`mt-2 block text-xs font-semibold ${state.level === "over" ? "text-neg" : "text-warn"}`}>
                          {state.level === "over" ? <>Over your limit by {money(state.over)}</> : <>{money(state.left)} left before your limit</>}
                        </span>
                      )}
                    </button>
                    {openGroup === g.id && view === "category" && g.id !== "none" && data.available && (
                      <div className="flex gap-2 px-4 pb-4">
                        <Button size="sm" variant="secondary" onClick={() => setBudgeting({ kind: "limit", category: g.id })}>
                          {budget ? "Change limit" : "Set a limit"}
                        </Button>
                        {budget && back === 0 && (
                          <Button size="sm" variant="secondary" onClick={() => setBudgeting({ kind: "extra", category: g.id })}>
                            Add more this month
                          </Button>
                        )}
                      </div>
                    )}
                    {openGroup === g.id && (
                      <ul className="divide-y divide-line border-t border-line">
                        {data.spending.filter((s) => inGroup(s, g.id)).map((s) => (
                          <li key={s.ref} className="flex items-center justify-between gap-3 px-4 py-3">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">{s.title}</span>
                              <span className="block text-xs text-ink-mute">
                                {new Date(s.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {money(s.amount)}
                              </span>
                            </span>
                            {s.canSort && data.available && (
                              <button type="button" onClick={() => setSorting(s)} className="min-h-10 shrink-0 cursor-pointer rounded-full border border-line px-3 text-xs font-bold text-accent">
                                {s.category === "none" ? "Add category" : categoryLabel(s.category)}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                  );
                })}
              </ul>
            )}

            {view === "category" && data.available && back === 0 && (
              <Button fullWidth variant="secondary" onClick={() => setBudgeting({ kind: "limit", category: null })}>
                Set a monthly limit
              </Button>
            )}
          </>
        )}
      </div>

      {budgeting && (
        <BudgetSheet
          action={budgeting}
          budgets={budgets}
          month={when.key}
          onClose={() => setBudgeting(null)}
          onSaved={() => {
            setBudgeting(null);
            load();
          }}
        />
      )}
      {sorting && (
        <Sheet label="Choose a category" busy={false} onClose={() => setSorting(null)}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">What was {sorting.title} for?</p>
            <CategoryChips value={sorting.category} onChange={sort} />
          </div>
        </Sheet>
      )}
    </AppShell>
  );
}
