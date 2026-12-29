"use client";

import Private from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { ruleLabel, type Account, type AccountsSummary } from "@/lib/accounts";

const TILE =
  "block min-h-24 w-full cursor-pointer rounded-xl border p-4 text-left shadow-e1 transition-[border-color,box-shadow] duration-200 hover:border-accent-line hover:shadow-e2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function Body({ name, amount, note }: { name: string; amount: number; note: string }) {
  return (
    <>
      <span className="block truncate text-sm font-bold text-ink">{name}</span>
      <span className="amount mt-1 block text-xl font-extrabold text-ink"><Private>{formatUSDC(amount)}</Private>
      </span>
      <span className="mt-1 block truncate text-xs text-ink-mute">{note}</span>
    </>
  );
}

/** Main first, then every account, as a compact grid. */
export default function AccountTiles({
  summary,
  onOpen,
  onNew,
}: {
  summary: AccountsSummary;
  onOpen: (account: Account) => void;
  onNew: () => void;
}) {
  const [hidden] = useBalanceHidden();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="min-h-24 rounded-xl border border-dashed border-line-strong bg-surface p-4">
        <Body name="Main" amount={Math.max(0, summary.unassigned)} note="Free to spend or move" />
      </div>
      {summary.accounts.map((a) => (
        <button key={a.id} type="button" onClick={() => onOpen(a)} className={`${TILE} border-line bg-surface`}>
          <Body name={a.name} amount={a.balance} note={ruleLabel(a, hidden)} />
        </button>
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
