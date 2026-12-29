"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import WalletSummary from "@/components/accounts/WalletSummary";
import { PageLoader } from "@/components/Loader";
import { useCached } from "@/lib/useCached";
import Private from "@/components/Private";
import MainSheet from "@/components/accounts/MainSheet";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import AccountTiles from "@/components/accounts/AccountTiles";
import OldFlex from "@/components/accounts/OldFlex";
import WalletSplit from "@/components/accounts/WalletSplit";
import { AccountSheet, NewAccountSheet } from "@/components/accounts/AccountSheets";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import type { AccountsSummary } from "@/lib/accounts";

function Accounts() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [summary, setSummary] = useCached<AccountsSummary | null>("accounts", null);
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const money = useDisplayMoney();
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setSummary(await api<AccountsSummary>("/api/accounts"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your accounts");
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);
  // Money arriving while the page is open is split and shown straight away.
  useActivityRealtime(user?.id, load);

  // The daily run makes scheduled moves once deployed; on a developer's computer, this page does.
  const scheduled = summary?.accounts.some((a) => a.schedule);
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !scheduled) return;
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [scheduled, load]);

  const open = summary?.accounts.find((a) => a.id === openId);

  function closeAll() {
    setOpenId(null);
    setCreating(false);
    if (params.size) router.replace("/accounts");
  }

  return (
    <AppShell wide title="Accounts" subtitle="Give your money a job">
      <div className="mx-auto max-w-4xl space-y-4 lg:max-w-6xl">
        {error && (
          <div className="space-y-2">
            <Alert>{error}</Alert>
            <Button size="sm" variant="secondary" onClick={load}>Try again</Button>
          </div>
        )}
        {!summary ? (
          !error && <PageLoader />
        ) : !summary.available ? (
          <Alert tone="info">Accounts are not switched on yet. Check back soon.</Alert>
        ) : (
          <div className="space-y-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0">
            <div className="space-y-4">
            <OldFlex onMoved={load} />
            <WalletSummary summary={summary} />
            {scheduled && (
              <Link href="/plans" className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-accent-line bg-accent-soft px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="font-bold text-ink">Automatic plans</span>
                <span className="font-bold text-accent">Manage</span>
              </Link>
            )}
            {summary.unassigned < 0 && (
              <Alert tone="info">
                Your accounts add up to <Private>{money.format(-summary.unassigned)}</Private> more than your wallet holds, because money was
                spent from outside them. Open an account and move some out.
              </Alert>
            )}
            <div className="hidden lg:block">
              <WalletSplit summary={summary} />
            </div>
            </div>
            <AccountTiles summary={summary} onOpenMain={() => setOpenId("main")} onOpen={(a) => setOpenId(a.id)} onNew={() => setCreating(true)} />
          </div>
        )}
      </div>

      {creating && summary?.available && (
        <NewAccountSheet summary={summary} taken={summary.accounts.map((a) => a.name)} onClose={closeAll} onDone={load} />
      )}
      {openId === "main" && summary?.available && <MainSheet summary={summary} onClose={closeAll} onDone={load} />}
      {open && summary && <AccountSheet key={open.id} account={open} summary={summary} onClose={closeAll} onDone={load} />}
    </AppShell>
  );
}

export default function AccountsPage() {
  return (
    <Suspense>
      <Accounts />
    </Suspense>
  );
}
