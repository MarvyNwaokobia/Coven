"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { formatLocal, formatUSDC } from "@/lib/format";
import { MONEY_CHANGED } from "@/lib/moneyChoice";
import { useBalanceUnit } from "@/lib/useBalanceUnit";
import { useCurrency } from "@/lib/useCurrency";

const SAVED = "coven.cache.rate:";
/** One request per currency however many figures are on screen; asked again after a minute. */
const asked = new Map<string, { at: number; rate: Promise<number | null> }>();

function fetchRate(code: string): Promise<number | null> {
  const last = asked.get(code);
  if (last && Date.now() - last.at < 60_000) return last.rate;
  const rate = api<{ rate?: number | null }>(`/api/balance?currency=${code}`).then((b) => b.rate ?? null);
  asked.set(code, { at: Date.now(), rate });
  rate.catch(() => asked.delete(code));
  return rate;
}

/**
 * Balances in whichever currency was chosen, the same on every screen. Falls back to USDC while there
 * is no rate. Payments, and the amounts you type, are always in USDC.
 */
export function useDisplayMoney() {
  const [unit, setUnit] = useBalanceUnit();
  const { currency, ready, preference, setPreference } = useCurrency();
  const [rates, setRates] = useState<Record<string, number>>({});
  const wanted = unit === "local" && currency.code !== "USD" && ready;

  useEffect(() => {
    if (!wanted) return;
    const code = currency.code;
    const keep = (rate: number) => setRates((r) => ({ ...r, [code]: rate }));
    try {
      const last = Number(localStorage.getItem(SAVED + code));
      if (last > 0) keep(last);
    } catch {}
    let stale = false;
    fetchRate(code)
      .then((rate) => {
        if (stale || rate === null) return;
        keep(rate);
        try {
          localStorage.setItem(SAVED + code, String(rate));
        } catch {}
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [wanted, currency.code]);

  const rate = wanted ? rates[currency.code] : undefined;
  const local = rate !== undefined;

  const format = useCallback(
    (usdc: number | string) => (rate === undefined ? formatUSDC(usdc) : formatLocal(Number(usdc) * rate, currency.symbol, 2)),
    [rate, currency.symbol]
  );

  const pick = useCallback(
    (value: string) => {
      if (value === "USDC") setUnit("usdc");
      else {
        setPreference(value);
        setUnit("local");
      }
      window.dispatchEvent(new Event(MONEY_CHANGED));
    },
    [setUnit, setPreference]
  );

  return {
    format,
    /** True when figures are being shown converted. */
    local,
    code: local ? currency.code : "USDC",
    currencyCode: currency.code,
    value: unit === "usdc" ? "USDC" : preference,
    pick,
  };
}
