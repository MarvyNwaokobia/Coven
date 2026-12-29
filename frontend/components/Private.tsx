"use client";

import { ReactNode } from "react";
import { CovenMark, EyeIcon, EyeOffIcon } from "@/components/Icons";
import { useBalanceHidden } from "@/lib/useBalanceHidden";

/** Coven's own stand-in for a hidden figure: a row of little circles of three, sized to the text. */
function HiddenAmount() {
  return (
    <span role="img" aria-label="Hidden" className="inline-flex items-center gap-[0.12em] align-[-0.08em]">
      {[0, 1, 2, 3].map((i) => (
        <CovenMark key={i} className="animate-scale-in h-[0.8em] w-[0.8em]" style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </span>
  );
}

/** Wrap any balance in this so that hiding balances covers it. */
export default function Private({ children }: { children: ReactNode }) {
  const [hidden] = useBalanceHidden();
  return <>{hidden ? <HiddenAmount /> : children}</>;
}

/** The eye button. It hides or shows every balance in the app, not only the one beside it. */
export function EyeToggle({ className = "" }: { className?: string }) {
  const [hidden, toggle] = useBalanceHidden();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={hidden ? "Show balances" : "Hide balances"}
      aria-pressed={hidden}
      className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition-[background-color,opacity,scale] duration-200 hover:bg-current/10 hover:opacity-100 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current ${className}`}
    >
      {hidden ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
    </button>
  );
}
