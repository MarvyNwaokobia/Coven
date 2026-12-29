"use client";

import { ReactNode, useEffect, useRef } from "react";
import Money from "@/components/Money";
import Private, { EyeToggle } from "@/components/Private";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { formatUSDC } from "@/lib/format";
import { ruleLabel, type Account } from "@/lib/accounts";

const GAP = 12; // the gap-3 between cards

/**
 * The balances as cards side by side: "Main" first, then one per account, then a new one. Swipe or
 * tap a name; the page shows whatever belongs to the chosen card underneath.
 */
export default function BalanceCarousel({
  main,
  accounts,
  selected,
  onSelect,
}: {
  /** The card for everything. */
  main: ReactNode;
  accounts: Account[] | null;
  /** "main", "new" or an account id. */
  selected: string;
  onSelect: (key: string) => void;
}) {
  const [hidden] = useBalanceHidden();
  const track = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keys = accounts ? ["main", ...accounts.map((a) => a.id), "new"] : ["main"];
  const names = accounts ? ["Main", ...accounts.map((a) => a.name), "+ New"] : ["Main"];
  const active = Math.max(0, keys.indexOf(selected));

  // Bring the chosen card and its name into view, also when the choice was restored on arrival.
  useEffect(() => {
    const el = track.current;
    const card = el?.children[active] as HTMLElement | undefined;
    if (el && card && Math.round(el.scrollLeft / (el.clientWidth + GAP)) !== active) el.scrollTo({ left: card.offsetLeft });
    const row = chips.current;
    const chip = row?.children[active] as HTMLElement | undefined;
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.clientWidth) / 2, behavior: "smooth" });
  }, [active, keys.length]);

  function show(index: number) {
    const el = track.current;
    const card = el?.children[index] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft, behavior: "smooth" });
    onSelect(keys[index]);
  }

  // Wait until the cards come to rest, so the page does not flash through every card passed over.
  function onScroll() {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = track.current;
      if (!el) return;
      const key = keys[Math.round(el.scrollLeft / (el.clientWidth + GAP))];
      if (key && key !== selected) onSelect(key);
    }, 90);
  }

  const slide = "w-full shrink-0 snap-center snap-always";
  const card = `${slide} hero flex min-h-48 flex-col rounded-3xl p-6 shadow-e3 lg:p-8`;

  return (
    <section aria-label="Balances" className="space-y-3">
      {keys.length > 1 && (
        <div ref={chips} className="no-scrollbar relative flex gap-2 overflow-x-auto" role="group" aria-label="Choose a balance">
          {names.map((name, i) => (
            <button
              key={keys[i]}
              type="button"
              aria-pressed={active === i}
              onClick={() => show(i)}
              className={`min-h-9 shrink-0 cursor-pointer rounded-full px-4 text-xs font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active === i ? "bg-accent text-white" : "bg-surface text-ink-soft hover:text-ink"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <div ref={track} onScroll={onScroll} className="no-scrollbar relative flex snap-x snap-mandatory gap-3 overflow-x-auto">
        <div className={`${slide} grid`}>{main}</div>

        {accounts?.map((a) => (
          <article key={a.id} aria-label={a.name} className={card}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] opacity-60">{a.name}</p>
              <EyeToggle className="-mr-1 -mt-3" />
            </div>
            <p className="mt-3 text-5xl">
              <Private>
                <Money text={formatUSDC(a.balance)} />
              </Private>
            </p>
            <p className="mt-auto pt-4 text-xs font-semibold opacity-75">
              {ruleLabel(a, hidden)}
              {a.spentThisMonth > 0 && !hidden && ` · spent ${formatUSDC(a.spentThisMonth)} this month`}
            </p>
          </article>
        ))}

        {accounts && (
          <div className={`${slide} flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong p-6 text-center`}>
            <p className="text-sm font-bold text-ink">Another account?</p>
            <p className="mt-1 text-xs text-ink-mute">Bills, food, or anything you are putting money by for.</p>
          </div>
        )}
      </div>
    </section>
  );
}
