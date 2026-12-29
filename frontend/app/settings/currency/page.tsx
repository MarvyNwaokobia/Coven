"use client";

import { MONEY_CHANGED } from "@/lib/moneyChoice";
import { useCached } from "@/lib/useCached";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Private, { EyeToggle } from "@/components/Private";
import SearchPicker from "@/components/SearchPicker";
import { Alert, Card, Skeleton } from "@/components/ui";
import { api } from "@/lib/api-client";
import { getCurrency } from "@/lib/currency";
import { currencyOptions } from "@/lib/currencyOptions";
import { formatLocal, formatUSDC } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { useBalanceUnit } from "@/lib/useBalanceUnit";
import { useCurrency } from "@/lib/useCurrency";

interface Balance {
  usdc: string;
  localEstimate: number | null;
  localCurrency: string;
  rate: number | null;
}

export default function CurrencySettingsPage() {
  const { user } = useAuth();
  const { currency, ready, preference, setPreference } = useCurrency();
  const [unit, setUnit] = useBalanceUnit();
  const [balance, setBalance] = useCached<Balance | null>("balance", null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || !ready) return;
    let stale = false;
    setError("");
    api<Balance>(`/api/balance?currency=${currency.code}`)
      .then((b) => !stale && setBalance(b))
      .catch((e) => !stale && setError(e instanceof Error ? e.message : "Could not load your balance"));
    return () => {
      stale = true;
    };
  }, [user, ready, currency.code]);

  function pick(value: string) {
    if (value === "USDC") return setUnit("usdc");
    setPreference(value);
    setUnit("local");
    window.dispatchEvent(new Event(MONEY_CHANGED));
  }

  // Only figures for the currency now chosen, never the previous one in the new symbol.
  const current = balance?.localCurrency === currency.code ? balance : null;
  const chosen = getCurrency(currency.code)!;

  return (
    <AppShell title="Currency" subtitle="What your balance is shown in" back>
      <div className="mx-auto max-w-xl space-y-4">
        {error && <Alert>{error}</Alert>}
        <Card className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-soft">In your wallet</p>
              <div className="amount mt-1 flex h-10 items-center text-3xl font-extrabold text-ink">
                {balance ? <Private>{formatUSDC(balance.usdc)}</Private> : <Skeleton className="h-8 w-32" />}
              </div>
              <p className="text-xs text-ink-mute">USDC</p>
            </div>
            <EyeToggle className="text-ink" />
          </div>
          {currency.code !== "USD" && (
            <div className="border-t border-line pt-3">
              <p className="text-xs font-semibold text-ink-soft">About, in {chosen.name}</p>
              <div className="amount mt-1 flex h-8 items-center text-2xl font-extrabold text-ink">
                {!current ? (
                  <Skeleton className="h-6 w-40" />
                ) : current.localEstimate === null ? (
                  <span className="text-sm font-semibold text-ink-soft">No rate available right now</span>
                ) : (
                  <Private>{formatLocal(current.localEstimate, chosen.symbol, 2)}</Private>
                )}
              </div>
              {current?.rate ? (
                <p className="text-xs text-ink-mute">
                  1 USDC ≈ {formatLocal(current.rate, chosen.symbol, current.rate < 10 ? 4 : 2)}. A market rate, not a payout quote.
                </p>
              ) : null}
            </div>
          )}
        </Card>

        <SearchPicker
          label="Show my balance in"
          searchLabel="Search currency or code"
          value={unit === "usdc" ? "USDC" : preference}
          onChange={pick}
          options={currencyOptions(currency.code)}
        />
      </div>
    </AppShell>
  );
}
