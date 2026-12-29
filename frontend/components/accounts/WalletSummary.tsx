"use client";

import CurrencySwitch from "@/components/CurrencySwitch";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";
import Money from "@/components/Money";
import Private from "@/components/Private";
import { setHidden, useBalanceHidden } from "@/lib/useBalanceHidden";
import { useDisplayMoney } from "@/lib/useDisplayMoney";
import type { AccountsSummary } from "@/lib/accounts";

/** The whole wallet in one card, with the currency and one eye for every balance on the page. */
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
          <button
            type="button"
            onClick={() => setHidden(everywhere, !hidden)}
            aria-label={hidden ? "Show all balances" : "Hide all balances"}
            aria-pressed={hidden}
            className="-mr-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/75 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {hidden ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
          </button>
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
