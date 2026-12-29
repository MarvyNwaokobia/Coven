"use client";

import { useEffect } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { owedTotal, type OwedSummary } from "@/lib/owed";
import { useCached } from "@/lib/useCached";

/** On Home while anything is unpaid, either way. */
/** `changed` is anything that differs once a request is paid or declined, so the totals follow. */
export default function OwedCard({ userId, changed }: { userId?: string; changed?: number }) {
  const [data, setData] = useCached<OwedSummary | null>("owed", null);
  useEffect(() => {
    if (!userId) return;
    api<OwedSummary>("/api/owed").then(setData).catch(() => {});
  }, [userId, setData, changed]);

  if (!data?.toYou?.length && !data?.byYou?.length) return null;
  return (
    <section aria-label="Who owes what" className="rounded-3xl bg-surface p-4 shadow-e1">
      <p className="text-sm font-bold text-ink">Who owes what</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(
          [
            ["Owed to you", data.toYou, "/owed"],
            ["You owe", data.byYou, "/owed?you"],
          ] as const
        ).map(([title, list, href]) => (
          <Link key={title} href={href} className="rounded-2xl bg-surface-2 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <span className="block text-xs text-ink-mute">{title}</span>
            <span className="amount mt-0.5 block text-lg font-extrabold text-ink">{formatUSDC(owedTotal(list))}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
