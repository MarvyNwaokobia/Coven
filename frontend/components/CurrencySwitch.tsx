"use client";

import SearchPicker from "@/components/SearchPicker";
import { currencyOptions } from "@/lib/currencyOptions";
import { useDisplayMoney } from "@/lib/useDisplayMoney";

const ON_HERO =
  "inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/10 pl-3 pr-2 text-xs font-bold text-white/85 transition-colors duration-200 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";
const ON_PAGE =
  "inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-2 text-xs font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The currency balances are shown in, with a search for the long list. One choice for the whole app. */
export default function CurrencySwitch({ onPage = false }: { onPage?: boolean }) {
  const money = useDisplayMoney();
  return (
    <SearchPicker
      label="Show balances in"
      searchLabel="Search currency or code"
      value={money.value}
      onChange={money.pick}
      options={currencyOptions(money.currencyCode)}
      trigger={
        <>
          {money.code}
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </>
      }
      triggerClassName={onPage ? ON_PAGE : ON_HERO}
    />
  );
}
