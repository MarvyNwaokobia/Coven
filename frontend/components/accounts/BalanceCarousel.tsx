"use client";

import { ReactNode, useEffect, useRef } from "react";
import Loader from "@/components/Loader";
import Money from "@/components/Money";
import Private, { EyeToggle } from "@/components/Private";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import { formatUSDC } from "@/lib/format";
import { ruleLabel, type Account } from "@/lib/accounts";

const GAP = 12; // the gap-3 between cards

function MainCard({ balance, className }: { balance: number | null; className: string }) {
  return (
    <article aria-label="Main" className={className}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] opacity-60">Main</p>
        <EyeToggle className="-mr-1 -mt-3" />
      </div>
      <p className="mt-2 flex h-12 items-center text-4xl sm:text-5xl">
        {balance === null ? (
          <Loader />
        ) : (
          <Private>
            <Money text={formatUSDC(balance)} />
          </Private>
        )}
      </p>
      <p className="mt-auto pt-4 text-xs font-semibold opacity-75">Money that is not in any account</p>
    </article>
  );
}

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
 * The balances as cards side by side: everything first, then Main, one per account, and a new one. Swipe, or
 * tap a dot; the page shows whatever belongs to the chosen card underneath.
 */
export default function BalanceCarousel({
  total,
  main,
  accounts,
  selected,
  onSelect,
}: {
  /** The card for everything you have. */
  total: ReactNode;
  /** What is left in the wallet outside the accounts. */
  main: number | null;
  accounts: Account[] | null;
  /** "all", "main", "new" or an account id. */
  selected: string;
  onSelect: (key: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keys = accounts ? ["all", "main", ...accounts.map((a) => a.id), "new"] : ["all"];
  const names = accounts ? ["Everything you have", "Main", ...accounts.map((a) => a.name), "New account"] : ["Everything you have"];
  const active = Math.max(0, keys.indexOf(selected));

  // Bring the chosen card into view, also when the choice was restored on arrival.
  useEffect(() => {
    const el = track.current;
    const card = el?.children[active] as HTMLElement | undefined;
    if (el && card && indexAt(el) !== active) el.scrollTo({ left: centred(el, card) });
  }, [active, keys.length]);

  // The card in the middle stands full size; its neighbours sit back, following the finger.
  const frame = useRef(0);
  function shape() {
    const el = track.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    for (const card of Array.from(el.children) as HTMLElement[]) {
      const offset = card.offsetLeft + card.offsetWidth / 2 - middle;
      const away = Math.min(1, Math.abs(offset) / (card.offsetWidth + GAP));
      // Shrink toward the middle, so a neighbour's edge stays in view.
      // Only the face inside the slot changes: resizing the slot itself would move the snap points.
      const face = card.firstElementChild as HTMLElement | null;
      if (!face) continue;
      face.style.transformOrigin = offset > 0 ? "left center" : "right center";
      face.style.scale = String(1 - away * 0.08);
      face.style.opacity = String(1 - away * 0.45);
    }
  }
  useEffect(shape);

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
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(shape);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = track.current;
      if (!el) return;
      const key = keys[indexAt(el)];
      if (key && key !== selected) onSelect(key);
    }, 90);
  }

  const slide = `${keys.length > 1 ? "w-[88%]" : "w-full"} shrink-0 snap-center snap-always`;
  const card = `hero flex min-h-48 flex-col rounded-3xl p-5 shadow-e3 lg:p-8`;

  return (
    <section aria-label="Balances" className="space-y-1.5">
      <div ref={track} onScroll={onScroll} className="no-scrollbar relative flex snap-x snap-mandatory gap-3 overflow-x-auto">
        <div className={`${slide} grid`}>{total}</div>

        {accounts && (
          <div className={`${slide} grid`}>
            <PrivacyScope.Provider value="main">
              <MainCard balance={main} className={card} />
            </PrivacyScope.Provider>
          </div>
        )}

        {accounts?.map((a) => (
          <div key={a.id} className={`${slide} grid`}>
            <PrivacyScope.Provider value={a.id}>
              <AccountCard account={a} className={card} />
            </PrivacyScope.Provider>
          </div>
        ))}

        {accounts && (
          <div className={`${slide} grid`}>
            <div className="flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong p-6 text-center">
              <p className="text-sm font-bold text-ink">Another account?</p>
              <p className="mt-1 text-xs text-ink-mute">Bills, food, or anything you are putting money by for.</p>
            </div>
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
