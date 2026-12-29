"use client";

import CurrencySwitch from "@/components/CurrencySwitch";
import Money from "@/components/Money";
import Private, { HideButton } from "@/components/Private";
import { setHidden, useBalanceHidden } from "@/lib/useBalanceHidden";
import { useDisplayMoney } from "@/lib/useDisplayMoney";
import type { AccountsSummary } from "@/lib/accounts";

/** The whole wallet in one card, with the currency and one button for every balance on the page. */
export default function WalletSummary({ summary }: { summary: AccountsSummary }) {
  const money = useDisplayMoney();
  const [hidden] = useBalanceHidden("wallet");
  const everywhere = ["wallet", "main", ...summary.accounts.map((a) => a.id)];

  return (
    <section aria-label="Your wallet" className="hero rounded-3xl p-5 shadow-e3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white/60">In your wallet</p>
        <div className="flex items-center gap-1">
          <CurrencySwitch />
          <HideButton hidden={hidden} onClick={() => setHidden(everywhere, !hidden)} label={hidden ? "Show all balances" : "Hide all balances"} className="text-white" />
        </div>
      </div>
      <p className="mt-1 flex h-12 items-center text-4xl">
        <Private scope="wallet">
          <Money text={money.format(summary.wallet)} />
        </Private>
      </p>
      <p className="mt-1 text-xs text-white/65">Tap an account below to add, move or pay.</p>
    </section>
  );
}
