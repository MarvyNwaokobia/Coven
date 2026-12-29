"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import AppShell from "@/components/AppShell";
import CategoryChips from "@/components/CategoryChips";
import Sheet from "@/components/Sheet";
import BudgetSheet, { type BudgetAction } from "@/components/BudgetSheet";
import CashSheet from "@/components/CashSheet";
import { budgetState } from "@/lib/budgets";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, EmptyState } from "@/components/ui";
import Private, { EyeToggle } from "@/components/Private";
import { ChevronRightIcon, HistoryIcon } from "@/components/Icons";
import CategoryIcon from "@/components/charts/CategoryIcon";
import Donut from "@/components/charts/Donut";
import PaceChart from "@/components/charts/PaceChart";
import MonthBars from "@/components/charts/MonthBars";
import { accountColor, categoryColor } from "@/lib/chartColors";
import { comparedWith, daysIn, monthsEnding, perDay, projected } from "@/lib/insights";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useCached } from "@/lib/useCached";
import { categoryLabel } from "@/lib/categories";
import { formatLocal, formatUSDC } from "@/lib/format";
import { getCurrency } from "@/lib/currency";
import type { Month, SpendingItem } from "@/lib/tracking-types";

/** Months back from this one; 0 is this month, on this device's calendar. */
function monthAt(back: number) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const to = new Date(now.getFullYear(), now.getMonth() - back + 1, 0, 23, 59, 59, 999);
  return {
    key: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`,
    label: from.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
    short: from.toLocaleDateString(undefined, { month: "short" }),
    query: `from=${from.toISOString()}&to=${to.toISOString()}&month=${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}&tz=${now.getTimezoneOffset()}`,
  };
}

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-surface p-4 shadow-e1">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-ink">{title}</h2>
        {note && <p className="text-xs text-ink-mute">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint: ReactNode }) {
  return (
    <div className="min-w-0 rounded-3xl bg-surface p-4 shadow-e1">
      <p className="text-xs text-ink-mute">{label}</p>
      <p className="amount mt-1 truncate text-lg font-extrabold text-ink">{value}</p>
      <p className="truncate text-xs text-ink-mute">{hint}</p>
    </div>
  );
}

export default function TrackingPage() {
  const { user } = useAuth();
  const [back, setBack] = useState(0);
  const [view, setView] = useState<"category" | "account">("category");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SpendingItem | null>(null);
  const [error, setError] = useState("");
  const [budgeting, setBudgeting] = useState<BudgetAction | null>(null);
  const when = monthAt(back);
  const [saved, setData] = useCached<Month | null>(`month:v2:${when.key}`, null);
  const data = saved?.daily && saved.cash !== undefined ? saved : null;
  /** The cash entry being changed, "new" to write one down, or null. */
  const [logging, setLogging] = useState<SpendingItem | "new" | null>(null);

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
  // Home's "Log cash" button arrives here.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("log")) {
      setLogging("new");
      window.history.replaceState(window.history.state, "", "/tracking");
    }
  }, []);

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
  const groups = (data ? (view === "category" ? data.byCategory : data.byAccount) : []).map((g) => ({
    ...g,
    color: view === "category" ? categoryColor(g.id) : accountColor(data?.accounts ?? [], g.id),
  }));
  const total = groups.reduce((sum, g) => sum + g.amount, 0);
  const inGroup = (s: SpendingItem, id: string) => (view === "category" ? s.category === id : s.account === id);
  const arrow = "flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink disabled:cursor-default disabled:opacity-35";
  const pick = (months: number) => {
    setBack(months);
    setOpenGroup(null);
  };

  const length = daysIn(when.key);
  const today = back === 0 ? new Date().getDate() : length;
  const before = monthAt(back + 1);
  const change = data ? comparedWith(data.daily, data.dailyBefore, today) : null;
  const heading = data && back === 0 ? projected(data.moneyOut, today, length) : null;
  const biggest = data?.spending.reduce<SpendingItem | null>((top, s) => (!top || s.amount > top.amount ? s : top), null);
  const people = new Map<string, number>();
  for (const s of data?.spending ?? []) if (s.title.startsWith("@")) people.set(s.title, (people.get(s.title) ?? 0) + s.amount);
  const topPerson = [...people].sort((a, b) => b[1] - a[1])[0];
  // Cash was never in the wallet, so what is left there does not count it.
  const kept = data ? data.moneyIn - (data.moneyOut - data.cash) : 0;
  const quiet = data && data.moneyOut === 0 && data.moneyIn === 0 && !data.trend.some((t) => t.out);

  return (
    <AppShell title="Your month" back action={<EyeToggle scope="history" />}>
      <div className="mx-auto max-w-lg space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-label="Earlier month" onClick={() => pick(back + 1)} className={arrow}>
            <ChevronRightIcon className="h-4 w-4 rotate-180" />
          </button>
          <p className="text-sm font-bold text-ink">{when.label}</p>
          <button type="button" aria-label="Later month" disabled={back === 0} onClick={() => pick(back - 1)} className={arrow}>
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>

        {error && <Alert>{error}</Alert>}
        {!data ? (
          !error && <PageLoader />
        ) : (
          <>
            {!data.available && <Alert>Categories switch on once the database has the tracking update.</Alert>}

            <section className="rounded-3xl bg-surface p-5 shadow-e2">
              <p className="text-xs text-ink-mute">{back === 0 ? "Spent so far" : "Spent"}</p>
              <p className="amount mt-1 text-4xl font-extrabold tracking-tight text-ink">{money(data.moneyOut)}</p>
              {change && (
                <p className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${change.more ? "bg-warn-soft text-warn" : "bg-pos-soft text-pos"}`}>
                  <span aria-hidden>{change.percent === 0 ? "=" : change.more ? "▲" : "▼"}</span>
                  {change.percent === 0 ? "Same as" : `${change.percent}% ${change.more ? "more" : "less"} than`} {back === 0 ? `this time in ${before.short}` : before.short}
                </p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
                <div>
                  <p className="text-xs text-ink-mute">Came in</p>
                  <p className="amount text-lg font-extrabold text-ink">{money(data.moneyIn)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-mute">{kept >= 0 ? (data.cash ? "Left in Coven" : "Left over") : "Spent over what came in"}</p>
                  <p className={`amount text-lg font-extrabold ${kept >= 0 ? "text-pos" : "text-neg"}`}>{money(Math.abs(kept))}</p>
                </div>
              </div>
              {data.moneyIn > 0 && (
                <p className="mt-2 text-xs text-ink-soft">
                  {kept > 0 ? `You kept ${Math.round((kept / data.moneyIn) * 100)}% of what came in.` : "All that came in has gone out again."}
                </p>
              )}
              {data.cash > 0 && <p className="mt-1 text-xs text-ink-soft">{money(data.cash)} of what you spent was cash.</p>}
            </section>

            {data.cashAvailable ? (
              <Button fullWidth onClick={() => setLogging("new")}>
                + Log cash spent
              </Button>
            ) : (
              <p className="px-1 text-xs text-ink-mute">Cash logging switches on once the database has the cash update.</p>
            )}

            {quiet ? (
              <EmptyState icon={<HistoryIcon className="h-5 w-5" />} title="Nothing yet" subtitle="Send or receive money and your charts appear here." />
            ) : (
              <>
                {data.daily.some(Boolean) || data.dailyBefore.some(Boolean) ? (
                  <Panel title="Spending pace">
                    <PaceChart daily={data.daily} before={data.dailyBefore} upTo={today} names={[when.short, before.short]} />
                    {heading && (
                      <p className="mt-3 rounded-2xl bg-surface-2 px-3 py-2 text-xs text-ink-soft">
                        At this pace you will have spent about <strong className="amount text-ink">{money(heading)}</strong> by {length} {when.short}.
                      </p>
                    )}
                  </Panel>
                ) : null}

                {total > 0 && (
                  <Panel title="Where it went">
                    <div role="group" aria-label="Group spending by" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1">
                      {(["category", "account"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={view === v}
                          onClick={() => { setView(v); setOpenGroup(null); }}
                          className={`min-h-9 cursor-pointer rounded-full text-sm font-bold transition-colors duration-200 ${view === v ? "bg-surface text-ink shadow-e1" : "text-ink-soft"}`}
                        >
                          By {v}
                        </button>
                      ))}
                    </div>
                    <Donut key={`${when.key}:${view}`} slices={groups} total={total} />
                    <ul className="mt-3 divide-y divide-line">
                      {groups.map((g) => (
                        <li key={g.id}>
                          <button type="button" aria-expanded={openGroup === g.id} onClick={() => setOpenGroup(openGroup === g.id ? null : g.id)} className="flex w-full cursor-pointer items-center gap-3 py-3 text-left">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ color: g.color, background: `color-mix(in srgb, ${g.color} 16%, transparent)` }}>
                              <CategoryIcon id={view === "category" ? g.id : "account"} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex justify-between gap-3 text-sm">
                                <span className="truncate font-bold text-ink">{g.label}</span>
                                <span className="amount shrink-0 font-extrabold text-ink">{money(g.amount)}</span>
                              </span>
                              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-2">
                                <span className="block h-full rounded-full" style={{ width: `${Math.max(3, (g.amount / total) * 100)}%`, background: g.color }} />
                              </span>
                            </span>
                            <ChevronRightIcon className={`h-4 w-4 shrink-0 text-ink-mute transition-transform duration-200 ${openGroup === g.id ? "rotate-90" : ""}`} />
                          </button>
                          {openGroup === g.id && (
                            <ul className="mb-3 divide-y divide-line rounded-2xl bg-surface-2 px-3">
                              {data.spending.filter((s) => inGroup(s, g.id)).map((s) => (
                                <li key={s.ref} className="flex items-center justify-between gap-3 py-2.5">
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-semibold text-ink">{s.title}</span>
                                    <span className="block text-xs text-ink-mute">
                                      {new Date(s.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {money(s.amount)}
                                      {s.cash && s.cash.currency !== "USD" && (
                                        <> · <Private scope="history">{formatLocal(s.cash.amount, getCurrency(s.cash.currency)?.symbol, 2)}</Private> cash</>
                                      )}
                                    </span>
                                  </span>
                                  {s.cash && (
                                    <button type="button" onClick={() => setLogging(s)} className="min-h-10 shrink-0 cursor-pointer rounded-full border border-line-strong px-3 text-xs font-bold text-accent">
                                      Edit
                                    </button>
                                  )}
                                  {s.canSort && data.available && (
                                    <button type="button" onClick={() => setSorting(s)} className="min-h-10 shrink-0 cursor-pointer rounded-full border border-line-strong px-3 text-xs font-bold text-accent">
                                      {s.category === "none" ? "Add category" : categoryLabel(s.category)}
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </>
            )}

            {data.available && (budgets.length > 0 || back === 0) && (
              <Panel title="Monthly limits" note={budgets.length ? "A guide, never a block" : undefined}>
                {budgets.length === 0 && <p className="mb-3 text-sm text-ink-soft">Choose what you would like to spend on food, transport and more. We tell you when you are close.</p>}
                <ul className="space-y-4">
                  {budgets.map((b) => {
                    const state = budgetState(b);
                    const color = state.level === "over" ? "var(--color-neg)" : state.level === "near" ? "var(--color-warn)" : categoryColor(b.category);
                    return (
                      <li key={b.category}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="font-bold text-ink">{categoryLabel(b.category)}</span>
                          <span className="text-ink-mute">
                            <span className="amount font-extrabold text-ink">{money(b.spent)}</span> of {money(state.allowed)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, state.percent)}%`, background: color }} />
                        </div>
                        <p className={`mt-1.5 text-xs ${state.level === "over" ? "font-semibold text-neg" : state.level === "near" ? "font-semibold text-warn" : "text-ink-mute"}`}>
                          {state.level === "over" ? (
                            <>Over by {money(state.over)}</>
                          ) : back === 0 ? (
                            <>{money(state.left)} left, about {money(perDay(state.left, today, length))} a day</>
                          ) : (
                            <>{money(state.left)} was left</>
                          )}
                        </p>
                        {back === 0 && (
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" variant="secondary" onClick={() => setBudgeting({ kind: "limit", category: b.category })}>
                              Change
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => setBudgeting({ kind: "extra", category: b.category })}>
                              Add more this month
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {back === 0 && (
                  <Button fullWidth variant="secondary" className={budgets.length ? "mt-4" : ""} onClick={() => setBudgeting({ kind: "limit", category: null })}>
                    Set a monthly limit
                  </Button>
                )}
              </Panel>
            )}

            {data.spending.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <Fact label="Daily average" value={money(data.moneyOut / today)} hint={`over ${today} ${today === 1 ? "day" : "days"}`} />
                <Fact label="Payments" value={data.spending.length} hint={<>{money(data.moneyOut / data.spending.length)} each</>} />
                {biggest && <Fact label="Biggest" value={money(biggest.amount)} hint={biggest.title} />}
                {topPerson && <Fact label="Paid most" value={topPerson[0]} hint={money(topPerson[1])} />}
              </div>
            )}

            {data.trend.some((t) => t.in || t.out) && (
              <Panel title="Six months" note="Tap a month">
                <MonthBars
                  trend={data.trend}
                  selected={when.key}
                  onSelect={(m) => pick(back + data.trend.length - 1 - monthsEnding(when.key, data.trend.length).indexOf(m))}
                />
              </Panel>
            )}
          </>
        )}
      </div>

      {logging && (
        <CashSheet
          entry={logging === "new" ? null : logging}
          onClose={() => setLogging(null)}
          onSaved={() => {
            setLogging(null);
            load();
          }}
        />
      )}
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
