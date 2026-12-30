"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import InvoiceStatusBadge from "@/components/InvoiceStatusBadge";
import { PageLoader } from "@/components/Loader";
import { BanknoteIcon } from "@/components/Icons";
import { Chip } from "@/components/Sheet";
import { Alert, EmptyState } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatIn, formatUSDC } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import type { Invoice } from "@/lib/invoices";

export default function InvoicesPage() {
  const { user } = useAuth();
  const [data, setData] = useState<{ available: boolean; invoices: Invoice[] } | null>(null);
  const [mine, setMine] = useState<boolean>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api<{ available: boolean; invoices: Invoice[] }>("/api/invoices")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your invoices"));
  }, [user]);

  // Opens on what needs paying, if anything does.
  const sent = mine ?? !data?.invoices.some((i) => !i.mine && i.status === "open");
  const list = data?.invoices.filter((i) => i.mine === sent) ?? [];

  return (
    <AppShell title="Invoices" subtitle="Bills you send and get" back>
      <div className="mx-auto max-w-lg space-y-3">
        {error && <Alert>{error}</Alert>}
        {!data ? (
          !error && <PageLoader />
        ) : !data.available ? (
          <Alert tone="info">Invoices are not switched on yet. Check back soon.</Alert>
        ) : (
          <>
            <Link href="/invoices/new" className="flex min-h-12 items-center justify-center rounded-full bg-accent px-4 text-sm font-bold text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              New invoice
            </Link>
            <div className="flex gap-2">
              <Chip on={sent} onClick={() => setMine(true)}>You sent</Chip>
              <Chip on={!sent} onClick={() => setMine(false)}>To pay</Chip>
            </div>
            {list.length === 0 ? (
              <EmptyState icon={<BanknoteIcon className="h-5 w-5" />} title="Nothing here yet" subtitle={sent ? "Send one to bill someone for goods or work." : "Invoices sent to you appear here."} />
            ) : (
              <ul className="divide-y divide-line/50 overflow-hidden rounded-2xl bg-surface shadow-e1">
                {list.map((i) => (
                  <li key={i.id}>
                    <Link href={`/invoices/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-ink">@{i.with}</span>
                        <span className="block truncate text-xs text-ink-mute">{i.items.map((x) => x.name).join(", ")}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="amount block text-sm font-extrabold text-ink">{i.currency ? formatIn(i.currency, i.localTotal!) : formatUSDC(i.total)}</span>
                        <InvoiceStatusBadge invoice={i} />
                      </span>
                    </Link>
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
