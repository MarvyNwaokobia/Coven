"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { useCached } from "@/lib/useCached";
import type { Invoice } from "@/lib/invoices";

/** On Home, only while an invoice is waiting to be paid. */
export default function InvoicesCard({ userId }: { userId?: string }) {
  const [data, setData] = useCached<{ invoices?: Invoice[] } | null>("invoices", null);
  useEffect(() => {
    if (userId) api<{ invoices: Invoice[] }>("/api/invoices").then(setData).catch(() => {});
  }, [userId, setData]);

  const waiting = (data?.invoices ?? []).filter((i) => !i.mine && i.status === "open");
  if (waiting.length === 0) return null;
  return (
    <Link
      href={waiting.length === 1 ? `/invoices/${waiting[0].id}` : "/invoices"}
      className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="text-sm font-bold text-ink">
        {waiting.length === 1 ? `Invoice from @${waiting[0].with}` : `${waiting.length} invoices to pay`}
      </span>
      <ChevronRightIcon aria-hidden="true" className="h-4 w-4 text-accent" />
    </Link>
  );
}
