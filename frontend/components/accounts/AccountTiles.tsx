"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import Private, { EyeToggle } from "@/components/Private";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import { ruleLabel, type Account, type AccountsSummary } from "@/lib/accounts";

const TILE =
  "block min-h-24 w-full cursor-pointer rounded-xl border p-4 text-left shadow-e1 transition-[border-color,box-shadow] duration-200 hover:border-accent-line hover:shadow-e2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function Tile({ name, amount, note, onOpen }: { name: string; amount: number; note: (hidden: boolean) => string; onOpen: () => void }) {
  const [hidden] = useBalanceHidden();
  const money = useDisplayMoney();
  return (
    <div className="relative">
      <button type="button" onClick={onOpen} className={`${TILE} border-line bg-surface`}>
        <span className="block truncate pr-7 text-sm font-bold text-ink">{name}</span>
        <span className="amount mt-1 flex h-7 items-center text-xl font-extrabold text-ink">
          <Private>{money.format(amount)}</Private>
        </span>
        <span className="mt-1 block truncate text-xs text-ink-mute">{note(hidden)}</span>
      </button>
      {/* Beside the tile's button, not inside it: hiding a figure must not open the account. */}
      <EyeToggle compact className="absolute right-1 top-1 text-ink" />
    </div>
  );
}

/** Main first, then every account, as a compact grid. */
export default function AccountTiles({
  summary,
  onOpenMain,
  onOpen,
  onNew,
}: {
  summary: AccountsSummary;
  onOpenMain: () => void;
  onOpen: (account: Account) => void;
  onNew: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
      <PrivacyScope.Provider value="main">
        <Tile name="Main" amount={Math.max(0, summary.unassigned)} note={() => "Free to spend or move"} onOpen={onOpenMain} />
      </PrivacyScope.Provider>
      {summary.accounts.map((a) => (
        <PrivacyScope.Provider key={a.id} value={a.id}>
          <Tile name={a.name} amount={a.balance} note={(hidden) => ruleLabel(a, hidden)} onOpen={() => onOpen(a)} />
        </PrivacyScope.Provider>
      ))}
      <button
        type="button"
        onClick={onNew}
        className={`${TILE} flex items-center justify-center border-dashed border-line-strong text-center text-sm font-bold text-accent`}
      >
        + New account
      </button>
    </div>
  );
}
