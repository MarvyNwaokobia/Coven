"use client";

import { ReactNode } from "react";
import { CovenMark, EyeIcon, EyeOffIcon } from "@/components/Icons";
import { useBalanceHidden } from "@/lib/useBalanceHidden";

/** Coven's own stand-in for a hidden figure: a row of little circles of three, sized to the text but kept small beside large balances. */
function HiddenAmount() {
  return (
    <span role="img" aria-label="Hidden" className="inline-flex items-center gap-[0.12em] align-[-0.08em]">
      {[0, 1, 2, 3].map((i) => (
        <CovenMark key={i} className="animate-scale-in h-[min(0.8em,1.25rem)] w-[min(0.8em,1.25rem)]" style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </span>
  );
}

/** Wrap any balance in this so that hiding balances covers it. */
export default function Private({ children, scope }: { children: ReactNode; scope?: string }) {
  const [hidden] = useBalanceHidden(scope);
  return <>{hidden ? <HiddenAmount /> : children}</>;
}

/**
 * The button itself. The eye matches the figures: open while they can be seen, closed while they are
 * hidden. The word says what tapping does. `compact` drops the word where there is no room for it.
 */
export function HideButton({ hidden, onClick, label, className = "", compact = false }: { hidden: boolean; onClick: () => void; label: string; className?: string; compact?: boolean }) {
  const Icon = hidden ? EyeOffIcon : EyeIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={hidden}
      className={`group flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center focus-visible:outline-none ${className}`}
    >
      <span className={`flex h-8 items-center justify-center gap-1.5 rounded-full bg-current/10 text-xs font-bold tracking-normal transition-[background-color,scale] duration-200 group-hover:bg-current/20 group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-current ${compact ? "w-8" : "px-3"}`}>
        <Icon className="h-4 w-4" />
        {!compact && <span aria-hidden>{hidden ? "Show" : "Hide"}</span>}
      </span>
    </button>
  );
}

/** Hides or shows the balances of the place it sits in, and no other. */
export function EyeToggle({ className = "", scope, compact = false }: { className?: string; scope?: string; compact?: boolean }) {
  const [hidden, toggle] = useBalanceHidden(scope);
  return <HideButton hidden={hidden} onClick={toggle} label={hidden ? "Show balances" : "Hide balances"} className={className} compact={compact} />;
}
