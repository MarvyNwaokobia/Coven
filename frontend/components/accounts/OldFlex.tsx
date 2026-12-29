"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import Private from "@/components/Private";
import { useCallback, useEffect, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/api-client";
import { runSavingsAction } from "@/lib/circle/savings";
import type { SavingsPosition } from "@/lib/savings";

/** Flex used to be a savings balance held on-chain. Shows only while money is still in it. */
export default function OldFlex({ onMoved }: { onMoved: () => void }) {
  const money = useDisplayMoney();
  const [balance, setBalance] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    // Nothing to show where savings is switched off or cannot be read.
    await api<{ positions?: SavingsPosition[] }>("/api/savings")
      .then((s) => setBalance(s.positions?.find((p) => p.kind === "flex")?.balance ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (balance <= 0) return null;

  async function moveBack() {
    setBusy(true);
    setError("");
    try {
      await runSavingsAction({ action: "withdraw", positionId: 0, amountUsdc: String(balance) });
      onMoved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      await load();
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-line/40 bg-surface p-4">
      <p className="text-sm text-ink">
        You have <strong className="amount"><Private>{money.format(balance)}</Private></strong> in the old Flex savings. Bring it back to
        Main to use it in your accounts.
      </p>
      {error && <Alert>{error}</Alert>}
      <Button size="sm" loading={busy} onClick={moveBack}>
        Bring it back
      </Button>
    </div>
  );
}
