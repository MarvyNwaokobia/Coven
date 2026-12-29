"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { PageLoader } from "@/components/Loader";
import { Alert, EmptyState } from "@/components/ui";
import Private, { EyeToggle } from "@/components/Private";
import { BanknoteIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useCached } from "@/lib/useCached";
import { formatUSDC } from "@/lib/format";
import { monthStart, salesTotals } from "@/lib/sales";
import type { Business, Sale } from "@/lib/server/business";

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A seller's day and month: what came in, from how many people, and each sale. */
export default function BusinessPage() {
  const { user } = useAuth();
  const [data, setData] = useCached<{ business: Business | null; sales: Sale[] } | null>("sales", null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    const load = () =>
      api<{ business: Business | null; sales: Sale[] }>(`/api/business?from=${monthStart()}`)
        .then((r) => {
          setData(r);
          setError("");
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Could not load your sales"));
    load();
    // A seller watches this while being paid, so it keeps itself fresh.
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 15_000);
    return () => clearInterval(timer);
  }, [user, setData]);

  const totals = data && salesTotals(data.sales);

  return (
    <AppShell title={data?.business?.name ?? "Your sales"} back action={<EyeToggle compact scope="history" />}>
      <div className="mx-auto max-w-lg space-y-4">
        {error && <Alert>{error}</Alert>}
        {data?.business && (
          <Link href="/invoices" className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-accent-line bg-accent-soft px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <span className="font-bold text-ink">Invoices</span>
            <span className="font-bold text-accent">Bill a customer</span>
          </Link>
        )}
        {!data || !totals ? (
          !error && <PageLoader />
        ) : !data.business ? (
          <EmptyState
            icon={<BanknoteIcon className="h-5 w-5" />}
            title="You are not selling yet"
            subtitle="Turn it on to see your sales here."
            action={<Link href="/settings/business" className="text-sm font-bold text-accent">Sell with Coven</Link>}
          />
        ) : (
          <>
            <section className="hero rounded-3xl p-5 shadow-e3">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white/55">Earned today</p>
              <p className="amount mt-2 text-4xl font-extrabold tracking-tight">{money(totals.today)}</p>
              <p className="mt-1 text-xs text-white/70">{count(totals.todayCount, "sale")}</p>
              <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-white/15 pt-3 text-sm">
                <span className="text-white/70">This month</span>
                <strong className="amount">{money(totals.month)}</strong>
              </div>
              <p className="mt-1 text-right text-xs text-white/55">
                {count(totals.monthCount, "sale")} · {count(totals.customers, "customer")}
              </p>
            </section>

            <Link href="/receive" className="flex min-h-13 items-center justify-center rounded-full bg-brand text-base font-bold text-white">
              Show my code to get paid
            </Link>

            {data.sales.length === 0 ? (
              <EmptyState icon={<BanknoteIcon className="h-5 w-5" />} title="No sales this month" subtitle="Payments from Coven users show here." />
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface shadow-e1">
                {data.sales.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-ink">@{s.from}</span>
                      <span className="block truncate text-xs text-ink-mute">
                        {new Date(s.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                        {s.note ? ` · ${s.note}` : ""}
                      </span>
                    </span>
                    <span className="amount shrink-0 text-sm font-extrabold text-pos">+{money(s.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
