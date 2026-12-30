"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { formatLocal } from "@/lib/format";
import { useCurrency } from "@/lib/useCurrency";

/**
 * What a USDC amount is roughly worth in your own currency, shown before you confirm. An estimate:
 * the payment itself is in USDC, and no rate is held.
 */
export default function LocalQuote({ amount, fee = true, className = "" }: { amount: number; fee?: boolean; className?: string }) {
  const { currency, ready } = useCurrency();
  const [rate, setRate] = useState<{ code: string; value: number } | null>(null);
  const wanted = ready && currency.code !== "USD" && amount > 0;

  useEffect(() => {
    if (!wanted) return;
    const code = currency.code;
    let stale = false;
    // Without a rate the line is simply not shown.
    api<{ rate?: number | null }>(`/api/balance?currency=${code}`)
      .then((b) => !stale && b.rate && setRate({ code, value: b.rate }))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [wanted, currency.code]);

  if (!wanted || rate?.code !== currency.code) return null;
  return (
    <p className={`text-xs text-ink-soft ${className}`}>
      About <strong className="text-ink">{formatLocal(amount * rate.value, currency.symbol, 2)}</strong>{" "}
      at today&apos;s rate of{" "}
      {formatLocal(rate.value, currency.symbol, 2)} to 1 USDC{fee ? " · no fee" : ""}. An estimate: you pay in USDC.
    </p>
  );
}
