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
import HowYouAreDoing from "@/components/tracking/HowYouAreDoing";
import MoneyTrail from "@/components/tracking/MoneyTrail";
import Saving from "@/components/tracking/Saving";
import Link from "next/link";
import { SAVINGS_ON } from "@/lib/network";
import { adviceFor, type Advice } from "@/lib/advice";
import type { StatementRow } from "@/lib/statement-types";
import { accountColor, categoryColor } from "@/lib/chartColors";
import { comparedWith, daysIn, monthsEnding, perDay, projected } from "@/lib/insights";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useCached } from "@/lib/useCached";
import { categoryLabel, OVERALL } from "@/lib/categories";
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

function Panel({ title, note, className = "", children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-3xl bg-surface p-4 shadow-e1 lg:p-5 ${className}`}>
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
  const data = saved?.before && saved.cash !== undefined ? saved : null;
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
  const [trail, setTrail] = useCached<StatementRow[]>(`trail:${when.key}`, []);
  const [wallet, setWallet] = useCached<string | null>("wallet-now", null);
  useEffect(() => {
    if (!user) return;
    const dates = new URLSearchParams(when.query);
    api<{ rows: StatementRow[] }>(`/api/history?from=${dates.get("from")}&to=${dates.get("to")}&limit=60`).then((h) => setTrail(h.rows ?? [])).catch(() => {});
    api<{ usdc?: string }>("/api/balance").then((b) => setWallet(b.usdc ?? null)).catch(() => {});
  }, [user, when.query, setTrail, setWallet]);
  // Home's "Log cash" button arrives here.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("log")) {
      setLogging("new");
      window.history.replaceState(window.history.state, "", "/tracking");
    }
  }, []);

  /** Set while "Other" is chosen and its words are being typed. */
  const [other, setOther] = useState<string | null>(null);

  async function sort(category: string | null, detail?: string) {
    const item = sorting!;
    setOther(null);
    setSorting(null);
    try {
      await api("/api/categories", { method: "PUT", json: { ref: item.ref, category, detail } });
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
  const earlierDays = (data?.before ?? []).filter((s) => back > 0 || s.day <= today);
  const sumOf = (items: { amount: number }[]) => items.reduce((sum, s) => sum + s.amount, 0);
  const advice = data
    ? adviceFor({
        current: back === 0,
        lastMonth: before.short,
        spent: data.moneyOut,
        spentBefore: sumOf(earlierDays),
        moneyIn: data.moneyIn,
        kept,
        categories: data.byCategory.map((g) => ({ ...g, before: sumOf(earlierDays.filter((s) => s.category === g.id)) })),
        limits: budgets.map((b) => {
          const state = budgetState(b);
          return { category: b.category, label: categoryLabel(b.category), level: state.level, over: state.over, left: state.left, perDay: perDay(state.left, today, length) };
        }),
      })
    : [];
  const balanceAfter = new Map(trail.flatMap((r) => (r.balanceAfter == null ? [] : [[r.id, r.balanceAfter] as const])));
  const act = (a: Advice) => {
    if (a.action === "limit") setBudgeting({ kind: "limit", category: a.category ?? null });
    else {
      const first = data?.spending.find((s) => s.category === "none" && s.canSort);
      if (first) setSorting(first);
      else setLogging(data?.spending.find((s) => s.category === "none" && s.cash) ?? null);
    }
  };
  const quiet = data && data.moneyOut === 0 && data.moneyIn === 0 && !data.trend.some((t) => t.out);

  return (
    <AppShell title="Your month" back wide action={<EyeToggle scope="history" />}>
      <div className="mx-auto max-w-lg space-y-3 lg:max-w-6xl lg:space-y-4">
        <div className="flex items-center justify-between gap-3 lg:max-w-sm">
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

            {/* One column on a phone, in the order numbered; two side by side on a wide screen. */}
            <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
              <section className="order-1 rounded-3xl bg-surface p-5 shadow-e2 lg:order-first lg:col-span-2 lg:p-6">
                <div className="lg:flex lg:items-end lg:justify-between lg:gap-8">
                  <div>
                    <p className="text-xs text-ink-mute">{back === 0 ? "Spent so far" : "Spent"}</p>
                    <p className="amount mt-1 text-4xl font-extrabold tracking-tight text-ink lg:text-5xl">{money(data.moneyOut)}</p>
                    {change && (
                      <p className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${change.more ? "bg-warn-soft text-warn" : "bg-pos-soft text-pos"}`}>
                        <span aria-hidden>{change.percent === 0 ? "=" : change.more ? "▲" : "▼"}</span>
                        {change.percent === 0 ? "Same as" : `${change.percent}% ${change.more ? "more" : "less"} than`} {back === 0 ? `this time in ${before.short}` : before.short}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 lg:mt-0 lg:flex lg:gap-10 lg:border-0 lg:pt-0">
                    <div>
                      <p className="text-xs text-ink-mute">Came in</p>
                      <p className="amount text-lg font-extrabold text-ink lg:text-2xl">{money(data.moneyIn)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-ink-mute">{kept >= 0 ? (data.cash ? "Left in Coven" : "Left over") : "Spent over what came in"}</p>
                      <p className={`amount text-lg font-extrabold lg:text-2xl ${kept >= 0 ? "text-pos" : "text-neg"}`}>{money(Math.abs(kept))}</p>
                    </div>
                    {back === 0 && wallet !== null && (
                      <div>
                        <p className="text-xs text-ink-mute">In your wallet now</p>
                        <p className="amount text-lg font-extrabold text-ink lg:text-2xl">{money(Number(wallet))}</p>
                      </div>
                    )}
                  </div>
                </div>
                {data.cash > 0 && <p className="mt-2 text-xs text-ink-soft">{money(data.cash)} of what you spent was cash.</p>}
                {data.cashAvailable ? (
                  <Button fullWidth className="mt-4 lg:w-auto" onClick={() => setLogging("new")}>
                    + Log cash spent
                  </Button>
                ) : (
                  <p className="mt-3 text-xs text-ink-mute">Cash logging switches on once the database has the cash update.</p>
                )}
              </section>

              {quiet ? (
                <div className="order-2 lg:col-span-2">
                  <EmptyState icon={<HistoryIcon className="h-5 w-5" />} title="Nothing yet" subtitle="Send or receive money and your charts appear here." />
                </div>
              ) : (
                <>
                  <div className="contents lg:flex lg:flex-col lg:gap-4">
                    {advice.length > 0 && (
                      <Panel title="How you are doing" className="order-2">
                        <HowYouAreDoing advice={advice} onAct={act} />
                      </Panel>
                    )}
                    <Panel title="Money in and out" note="With your balance after each" className="order-3">
                      <MoneyTrail key={when.key} rows={trail} cash={data.spending.filter((s) => s.cash)} />
                    </Panel>
                    {data.spending.length > 0 && (
                      <div className="order-4 grid grid-cols-2 gap-3">
                        <Fact label="Daily average" value={money(data.moneyOut / today)} hint={`over ${today} ${today === 1 ? "day" : "days"}`} />
                        <Fact label="Payments" value={data.spending.length} hint={<>{money(data.moneyOut / data.spending.length)} each</>} />
                        {biggest && <Fact label="Biggest" value={money(biggest.amount)} hint={biggest.title} />}
                        {topPerson && <Fact label="Paid most" value={topPerson[0]} hint={money(topPerson[1])} />}
                      </div>
                    )}
                    {data.available && (budgets.length > 0 || back === 0) && (
                      <Panel title="Monthly limits" note={budgets.length ? "A guide, never a block" : undefined} className="order-8">
                {budgets.length === 0 && <p className="mb-3 text-sm text-ink-soft">Choose what you would like to spend on food, transport and more. We tell you when you are close.</p>}
                <ul className="space-y-4">
                  {budgets.map((b) => {
                    const state = budgetState(b);
                    const color = state.level === "over" ? "var(--color-neg)" : state.level === "near" ? "var(--color-warn)" : b.category === OVERALL ? "var(--color-accent)" : categoryColor(b.category);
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
                  </div>

                  <div className="contents lg:flex lg:flex-col lg:gap-4">
                    {(data.daily.some(Boolean) || data.dailyBefore.some(Boolean)) && (
                      <Panel title="Day by day" note="Drag to read a day" className="order-5">
                        <PaceChart daily={data.daily} before={data.dailyBefore} upTo={today} names={[when.short, before.short]} />
                        {heading && (
                          <p className="mt-3 rounded-2xl bg-surface-2 px-3 py-2 text-xs text-ink-soft">
                            At this pace you will have spent about <strong className="amount text-ink">{money(heading)}</strong> by {length} {when.short}.
                          </p>
                        )}
                      </Panel>
                    )}
                    {total > 0 && (
                      <Panel title="Where it went" className="order-6">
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
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ color: g.id === "none" ? "var(--color-ink-soft)" : g.color, background: `color-mix(in srgb, ${g.color} 16%, transparent)` }}>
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
                                      {balanceAfter.has(s.ref) && <> · balance after {money(balanceAfter.get(s.ref)!)}</>}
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
                                      {s.category === "none" ? "Add category" : (s.detail ?? categoryLabel(s.category))}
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
                    {data.trend.some((t) => t.in || t.out) && (
                      <Panel title="Six months" note="Tap a month" className="order-7">
                        <MonthBars
                          trend={data.trend}
                          selected={when.key}
                          onSelect={(m) => pick(back + data.trend.length - 1 - monthsEnding(when.key, data.trend.length).indexOf(m))}
                        />
                      </Panel>
                    )}
                    {SAVINGS_ON && back === 0 && (
                      <Panel title="Saving" className="order-9">
                        <Saving savedThisMonth={data.saved ?? 0} month={when.short} />
                      </Panel>
                    )}
                    {back === 0 && (
                      <Link href="/scheduled" className="order-9 flex min-h-14 items-center justify-between gap-3 rounded-3xl bg-surface px-4 shadow-e1">
                        <span>
                          <span className="block text-sm font-bold text-ink">Scheduled money</span>
                          <span className="block text-xs text-ink-mute">Rent, data and anything that comes round</span>
                        </span>
                        <ChevronRightIcon className="h-4 w-4 shrink-0 text-ink-mute" />
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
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
        <Sheet label="Choose a category" busy={false} onClose={() => { setSorting(null); setOther(null); }}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">What was {sorting.title} for?</p>
            <CategoryChips
              value={other !== null ? "other" : sorting.category}
              // Other waits for its words; everything else saves at once.
              onChange={(c) => (c === "other" ? setOther(sorting.detail ?? "") : sort(c))}
              detail={other ?? ""}
              onDetail={other !== null ? setOther : undefined}
            />
            {other !== null && (
              <Button fullWidth onClick={() => sort("other", other)}>
                Save
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </AppShell>
  );
}
