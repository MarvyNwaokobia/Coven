"use client";

import Link from "next/link";
import Private from "@/components/Private";
import { payLink, useScheduled } from "@/lib/useScheduled";
import { daysUntil, dueLabel } from "@/lib/schedule";
import { formatUSDC } from "@/lib/format";

/** On Home: what falls due within three days, or has passed. Nothing otherwise. */
export default function ScheduledDue() {
  const { data, today } = useScheduled();
  const due = (data?.items ?? []).filter((s) => daysUntil(s.nextDate, today) <= 3);
  if (!due.length) return null;
  return (
    <section aria-label="Due soon" className="rounded-3xl bg-surface p-4 shadow-e1">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-bold text-ink">Due soon</h2>
        <Link href="/scheduled" className="flex min-h-9 items-center text-xs font-bold text-accent">See all</Link>
      </div>
      <ul className="divide-y divide-line">
        {due.map((s) => {
          const days = daysUntil(s.nextDate, today);
          return (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-ink">{s.name}</span>
                <span className={`block text-xs ${days < 0 ? "font-semibold text-neg" : "text-ink-mute"}`}>
                  {dueLabel(days)}
                  {s.amount !== null && <> · <Private scope="history">{formatUSDC(s.amount)}</Private></>}
                </span>
              </span>
              <Link href={s.to ? payLink(s) : "/scheduled"} className="flex min-h-10 shrink-0 items-center rounded-full bg-brand px-4 text-xs font-bold text-white">
                {s.to ? "Pay now" : "Open"}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
