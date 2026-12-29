"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import CurrencySwitch from "@/components/CurrencySwitch";
import { PageLoader } from "@/components/Loader";
import { useCached } from "@/lib/useCached";
import Private from "@/components/Private";
import MainSheet from "@/components/accounts/MainSheet";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import AccountTiles from "@/components/accounts/AccountTiles";
import OldFlex from "@/components/accounts/OldFlex";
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

  const open = summary?.accounts.find((a) => a.id === openId);

  function closeAll() {
    setOpenId(null);
    setCreating(false);
    if (params.size) router.replace("/accounts");
  }

  return (
    <AppShell title="Accounts" subtitle="Give your money a job">
      <div className="mx-auto max-w-4xl space-y-4">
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
          <>
            <OldFlex onMoved={load} />
            <div className="flex justify-end empty:hidden">
              <CurrencySwitch onPage />
            </div>
            {summary.unassigned < 0 && (
              <Alert tone="info">
                Your accounts add up to <Private>{money.format(-summary.unassigned)}</Private> more than your wallet holds, because money was
                spent from outside them. Open an account and move some out.
              </Alert>
            )}
            <p className="text-sm text-ink-soft">
              Your wallet holds <strong className="amount text-ink"><Private>{money.format(summary.wallet)}</Private></strong>. Accounts split it
              up by purpose, and the rest is in Main. Tap one to add money, pay from it, or have it filled automatically.
            </p>
            <AccountTiles summary={summary} onOpenMain={() => setOpenId("main")} onOpen={(a) => setOpenId(a.id)} onNew={() => setCreating(true)} />
          </>
        )}
      </div>

      {creating && summary?.available && (
        <NewAccountSheet taken={summary.accounts.map((a) => a.name)} onClose={closeAll} onDone={load} />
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
