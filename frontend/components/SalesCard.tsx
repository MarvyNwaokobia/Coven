"use client";

import { useEffect } from "react";
import Link from "next/link";
import Private from "@/components/Private";
import { api } from "@/lib/api-client";
import { useCached } from "@/lib/useCached";
import { formatUSDC } from "@/lib/format";
import { monthStart, salesTotals } from "@/lib/sales";
import type { Business, Sale } from "@/lib/server/business";

/** Today's takings on Home, only for people who sell. */
export default function SalesCard({ userId }: { userId?: string }) {
  const [data, setData] = useCached<{ business: Business | null; sales: Sale[] } | null>("sales", null);
  useEffect(() => {
    if (!userId) return;
    api<{ business: Business | null; sales: Sale[] }>(`/api/business?from=${monthStart()}`).then(setData).catch(() => {});
  }, [userId, setData]);

  if (!data?.business) return null;
  const totals = salesTotals(data.sales);
  return (
    <Link href="/business" className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-e1">
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-ink">{data.business.name}</span>
        <span className="block text-xs text-ink-mute">
          {totals.todayCount} {totals.todayCount === 1 ? "sale" : "sales"} today
        </span>
      </span>
      <span className="amount shrink-0 text-base font-extrabold text-pos">
        <Private scope="history">{formatUSDC(totals.today)}</Private>
      </span>
    </Link>
  );
}
