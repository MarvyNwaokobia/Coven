"use client";

import { ReactNode, useEffect, useRef } from "react";
import Money from "@/components/Money";
import Private, { EyeToggle } from "@/components/Private";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import { formatUSDC } from "@/lib/format";
import { ruleLabel, type Account } from "@/lib/accounts";

const GAP = 12; // the gap-3 between cards

function AccountCard({ account: a, className }: { account: Account; className: string }) {
  const [hidden] = useBalanceHidden();
  return (
    <article aria-label={a.name} className={className}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] opacity-60">{a.name}</p>
        <EyeToggle className="-mr-1 -mt-3" />
      </div>
      <p className="mt-2 flex h-12 items-center text-4xl sm:text-5xl">
        <Private>
          <Money text={formatUSDC(a.balance)} />
        </Private>
      </p>
      <p className="mt-auto pt-4 text-xs font-semibold opacity-75">
        {ruleLabel(a, hidden)}
        {a.spentThisMonth > 0 && !hidden && ` · spent ${formatUSDC(a.spentThisMonth)} this month`}
      </p>
    </article>
  );
}

/**
 * The balances as cards side by side: "Main" first, then one per account, then a new one. Swipe, or tap a dot; the page shows whatever belongs to the chosen card underneath.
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
  const track = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keys = accounts ? ["main", ...accounts.map((a) => a.id), "new"] : ["main"];
  const names = accounts ? ["Main", ...accounts.map((a) => a.name), "+ New"] : ["Main"];
  const active = Math.max(0, keys.indexOf(selected));

  // Bring the chosen card into view, also when the choice was restored on arrival.
  useEffect(() => {
    const el = track.current;
    const card = el?.children[active] as HTMLElement | undefined;
    if (el && card && indexAt(el) !== active) el.scrollTo({ left: centred(el, card) });
  }, [active, keys.length]);

  // Cards are a little narrower than the track, so the next one peeks in and invites a swipe.
  const indexAt = (el: HTMLElement) => Math.round(el.scrollLeft / ((el.firstElementChild as HTMLElement).offsetWidth + GAP));
  const centred = (el: HTMLElement, card: HTMLElement) => card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;

  function show(index: number) {
    const el = track.current;
    const card = el?.children[index] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: centred(el, card), behavior: "smooth" });
    onSelect(keys[index]);
  }

  // Wait until the cards come to rest, so the page does not flash through every card passed over.
  function onScroll() {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = track.current;
      if (!el) return;
      const key = keys[indexAt(el)];
      if (key && key !== selected) onSelect(key);
    }, 90);
  }

  const slide = `${keys.length > 1 ? "w-[88%]" : "w-full"} shrink-0 snap-center snap-always`;
  const card = `${slide} hero flex min-h-48 flex-col rounded-3xl p-5 shadow-e3 lg:p-8`;

  return (
    <section aria-label="Balances" className="space-y-1.5">
      <div ref={track} onScroll={onScroll} className="no-scrollbar relative flex snap-x snap-mandatory gap-3 overflow-x-auto">
        <div className={`${slide} grid`}>{main}</div>

        {accounts?.map((a) => (
          <PrivacyScope.Provider key={a.id} value={a.id}>
            <AccountCard account={a} className={card} />
          </PrivacyScope.Provider>
        ))}

        {accounts && (
          <div className={`${slide} flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong p-6 text-center`}>
            <p className="text-sm font-bold text-ink">Another account?</p>
            <p className="mt-1 text-xs text-ink-mute">Bills, food, or anything you are putting money by for.</p>
          </div>
        )}
      </div>

      {keys.length > 1 && (
        <div className="flex justify-center" role="group" aria-label="Choose a balance">
          {names.map((name, i) => (
            // A small dot inside a larger button, so it is still easy to tap.
            <button
              key={keys[i]}
              type="button"
              aria-label={name}
              aria-pressed={active === i}
              onClick={() => show(i)}
              className="flex h-6 cursor-pointer items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className={`h-1.5 rounded-full transition-all duration-200 ${active === i ? "w-5 bg-accent" : "w-1.5 bg-line-strong"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
