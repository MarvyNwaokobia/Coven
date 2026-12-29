"use client";

import { PageLoader } from "@/components/Loader";
import { useCached } from "@/lib/useCached";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import ActionSheet from "@/components/savings/ActionSheet";
import SavingsView from "@/components/savings/SavingsView";
import type { Panel } from "@/components/savings/types";
import { Alert, Button, EmptyState } from "@/components/ui";
import { LockIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { runSavingsAction } from "@/lib/circle/savings";
import { useAuth } from "@/lib/useAuth";
import { formatUSDC } from "@/lib/format";
import type { SavingsAction, SavingsPosition } from "@/lib/savings";
import { isSavingsAccount, type AccountsSummary } from "@/lib/accounts";

function doneMessage(action: SavingsAction, panel: Panel, to: string): string {
  const name = "position" in panel ? panel.position.name : "name" in action ? action.name : "";
  switch (action.action) {
    case "deposit":
      return `Done. ${formatUSDC(action.amountUsdc)} added to ${name}.`;
    case "withdraw":
      return `Done. ${formatUSDC(action.amountUsdc)} is back in ${to}.`;
    case "break-lock":
      return `Done. “${name}” is open and your money is back in ${to}.`;
    case "open-lock":
      return `Done. “${name}” is locked.`;
    case "open-target":
      return `Done. Your “${name}” goal is ready.`;
    case "auto-save":
      return `Auto-save into “${name}” is on.`;
    case "stop-auto-save":
      return `Auto-save into “${name}” is off.`;
  }
}

function Savings() {
  const { user } = useAuth();
  const params = useSearchParams();
  const wanted = params.get("new");
  // From the plans page: change or stop one plan's auto-save, both of which need a PIN here.
  const changing = params.get("change");
  const stopping = params.get("stop");
  const [data, setData] = useCached<{ available: boolean; positions: SavingsPosition[]; autoSaveOn?: boolean } | null>("savings", null);
  const [wallet, setWallet] = useCached<number | null>("wallet", null);
  const [accounts, setAccounts] = useCached<AccountsSummary | null>("accounts", null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loadError, setLoadError] = useState("");
  const [hint, setHint] = useState("");
  // True once this visit has its own answer, not only what was shown last time.
  const [fresh, setFresh] = useState(false);

  const load = useCallback(async () => {
    // The wallet balance is a nicety: the page still works if it cannot be read.
    api<{ usdc: string }>("/api/balance")
      .then((b) => setWallet(Number(b.usdc)))
      .catch(() => setWallet(null));
    // Without accounts, money simply comes from the wallet.
    api<AccountsSummary>("/api/accounts")
      .then((a) => setAccounts(a.available ? a : null))
      .catch(() => setAccounts(null));
    try {
      setData(await api<{ available: boolean; positions: SavingsPosition[]; autoSaveOn?: boolean }>("/api/savings"));
      setLoadError("");
      setFresh(true);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load your savings");
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // While testing auto-save, look again every half minute so each turn happens and shows.
  const running = (data?.positions ?? []).some((p) => p.autoSave);
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !running || busy) return;
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [running, busy, load]);

  // A link can ask for a new lock or goal. Opened here because the pop-up only exists in the browser.
  useEffect(() => {
    if (wanted === "lock") setPanel({ type: "new-lock" });
    if (wanted === "target") setPanel({ type: "new-target" });
  }, [wanted]);

  // "Auto-save" from elsewhere: straight into the form when only one plan can take it.
  useEffect(() => {
    if (wanted !== "auto" || !fresh || !data) return;
    const ready = data.positions.filter((p) => !p.autoSave && (p.kind === "target" || p.locked));
    if (!data.autoSaveOn) setHint("Auto-save is not switched on yet.");
    else if (ready.length === 1) setPanel({ type: "auto", position: ready[0] });
    else if (ready.length > 1) {
      setHint("Tap Auto-save on the plan you want to fill.");
      requestAnimationFrame(() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" }));
    } else if (data.positions.some((p) => p.autoSave)) setHint("Auto-save is already on for your plans.");
    else {
      setHint("Auto-save fills a lock or a goal, so make one first.");
      setPanel({ type: "new-target" });
    }
    // Once per visit: later refreshes must not reopen the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, fresh]);

  useEffect(() => {
    if (!fresh || !data) return;
    const position = data.positions.find((p) => String(p.id) === (changing ?? stopping));
    if (position) setPanel({ type: changing ? "auto" : "stop-auto", position });
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changing, stopping, fresh]);

  // Refresh when a lock reaches its date, so its buttons change without a reload.
  useEffect(() => {
    const next = Math.min(...(data?.positions ?? []).filter((p) => p.locked).map((p) => p.date! * 1000));
    const wait = next - Date.now();
    if (!Number.isFinite(wait) || wait > 86_400_000) return;
    const timer = setTimeout(load, Math.max(wait, 0) + 5000);
    return () => clearTimeout(timer);
  }, [data, load]);

  function open(next: Panel) {
    setError("");
    setDone("");
    setPanel(next);
  }

  const close = useCallback(() => setPanel(null), []);

  async function submit(action: SavingsAction) {
    setBusy(true);
    setError("");
    setProgress("Getting ready…");
    try {
      const { accountUpdated, savedNow } = await runSavingsAction(action, (step) =>
        setProgress(
          step === "approve"
            ? "Step 1 of 2: enter your PIN to allow this amount into savings."
            : "Enter your PIN to confirm. Then give it a few seconds."
        )
      );
      const to = !accounts ? "your wallet" : (accounts.accounts.find((a) => a.id === action.accountId)?.name ?? "Main");
      const first = action.action !== "auto-save" ? "" : savedNow ? ` The first ${formatUSDC(action.amountUsdc)} has moved.` : " The first one has not moved yet: the daily check will try again.";
      setDone(doneMessage(action, panel!, to) + first);
      if (!accountUpdated) setError("Your money moved, but the account total could not be updated.");
      setPanel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      // Balances come from the chain, so reload even after a failure.
      await load();
      setBusy(false);
    }
  }

  return (
    <AppShell title="Locks and goals" subtitle="Put money aside" back>
      <div className="mx-auto max-w-4xl space-y-4">
        {loadError && (
          <div className="space-y-2">
            <Alert>{loadError}</Alert>
            <Button size="sm" variant="secondary" onClick={load}>
              Try again
            </Button>
          </div>
        )}
        {done && <Alert tone="pos">{done}</Alert>}
        {hint && !done && <Alert tone="info">{hint}</Alert>}
        {!panel && error && <Alert>{error}</Alert>}

        {!data ? (
          !loadError && <PageLoader />
        ) : !data.available ? (
          <EmptyState icon={<LockIcon className="h-5 w-5" />} title="Savings is not switched on yet" subtitle="Check back soon." />
        ) : (
          <SavingsView
            positions={data.positions}
            wallet={wallet}
            savingsBalance={accounts?.accounts.find(isSavingsAccount)?.balance ?? null}
            savingsId={accounts?.accounts.find(isSavingsAccount)?.id ?? null}
            busy={busy}
            open={open}
            autoSaveOn={data.autoSaveOn === true}
          />
        )}
      </div>

      {panel && (
        <ActionSheet
          key={`${panel.type}-${"position" in panel ? panel.position.id : ""}`}
          panel={panel}
          wallet={wallet}
          accounts={accounts}
          busy={busy}
          progress={progress}
          error={error}
          onClose={close}
          onSubmit={submit}
        />
      )}
    </AppShell>
  );
}

export default function SavingsPage() {
  return (
    <Suspense>
      <Savings />
    </Suspense>
  );
}
