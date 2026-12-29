"use client";

import Link from "next/link";
import Private from "@/components/Private";
import { ProgressBar } from "@/components/ui";
import { demoMonthly, type SavingsPosition } from "@/lib/savings";
import { useCached } from "@/lib/useCached";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { useEffect } from "react";

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;

/** Locks and goals beside the month: what is put away, how far each goal is, and the demo rates. */
export default function Saving({ savedThisMonth, month }: { savedThisMonth: number; month: string }) {
  const [data, setData] = useCached<{ available: boolean; positions: SavingsPosition[] } | null>("savings", null);
  useEffect(() => {
    api<{ available: boolean; positions: SavingsPosition[] }>("/api/savings").then(setData).catch(() => {});
  }, [setData]);
  if (!data?.available) return null;

  const plans = data.positions.filter((p) => p.kind !== "flex" && p.balance + (p.goal ?? 0) > 0);
  const total = plans.reduce((sum, p) => sum + p.balance, 0);
  const goals = plans.filter((p) => p.goal);
  const earning = demoMonthly(plans);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-ink-mute">In locks and goals now</p>
          <p className="amount text-lg font-extrabold text-ink">{money(total)}</p>
        </div>
        <div>
          <p className="text-xs text-ink-mute">{savedThisMonth < 0 ? `Taken back in ${month}` : `Put away in ${month}`}</p>
          <p className={`amount text-lg font-extrabold ${savedThisMonth > 0 ? "text-pos" : "text-ink"}`}>{money(Math.abs(savedThisMonth))}</p>
        </div>
      </div>

      {goals.map((p) => {
        const percent = Math.min(100, Math.floor((p.balance / p.goal!) * 100));
        return (
          <div key={p.id}>
            <div className="mb-1.5 flex justify-between gap-3 text-sm">
              <span className="truncate font-bold text-ink">{p.name}</span>
              <span className="shrink-0 text-ink-mute">
                <span className="amount font-extrabold text-ink">{money(p.balance)}</span> of {money(p.goal!)}
              </span>
            </div>
            <ProgressBar value={percent} tone={percent >= 100 ? "pos" : "accent"} label={`${p.name} progress`} />
          </div>
        );
      })}

      {earning > 0 && (
        <p className="rounded-2xl bg-surface-2 px-3 py-2 text-xs text-ink-soft">
          <strong className="text-ink">Example only:</strong> at the demo rates this would add about <span className="amount font-bold text-ink">{money(earning)}</span> a month. Nothing is earned or paid.
        </p>
      )}

      <Link href="/savings" className="flex min-h-10 items-center justify-center rounded-full border border-line-strong text-sm font-bold text-accent">
        {plans.length ? "Open locks and goals" : "Start a lock or goal"}
      </Link>
    </div>
  );
}
