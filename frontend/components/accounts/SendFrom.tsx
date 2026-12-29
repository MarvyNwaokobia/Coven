"use client";

import { useState } from "react";
import Sheet from "@/components/Sheet";
import Private, { EyeToggle } from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import { PrivacyScope } from "@/lib/useBalanceHidden";
import type { Source } from "@/lib/sendFrom";

/**
 * Where the money comes from and how much is there, on one line under the amount. Tapping it lists
 * the other places it could come from.
 */
export default function SendFrom({
  sources,
  chosen,
  amount,
  onChange,
}: {
  sources: Source[];
  chosen: Source;
  amount: number;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const choice = sources.length > 1;

  return (
    <div className="flex items-center justify-center gap-1">
      <button
        type="button"
        disabled={!choice}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-2 px-4 text-sm font-semibold text-ink disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="text-ink-mute">From {chosen.name}</span>
        <span className="amount font-bold">
          {chosen.balance === null ? "…" : <Private scope={chosen.id || "main"}>{formatUSDC(chosen.balance)}</Private>}
        </span>
        {choice && (
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <EyeToggle scope={chosen.id || "main"} className="text-ink" />

      {open && (
        <Sheet label="Send from" busy={false} onClose={() => setOpen(false)}>
          <div className="p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-ink">Send from</h2>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer text-sm font-bold text-accent">
                Close
              </button>
            </div>
            <ul className="mt-3 space-y-1">
              {sources.map((s) => {
                const short = s.id !== "" && s.balance !== null && s.balance < amount;
                return (
                  <li key={s.id}>
                    <PrivacyScope.Provider value={s.id || "main"}>
                      <button
                        type="button"
                        disabled={short}
                        aria-current={s.id === chosen.id}
                        onClick={() => {
                          onChange(s.id);
                          setOpen(false);
                        }}
                        className={`flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          s.id === chosen.id ? "bg-accent-soft" : "hover:bg-surface-2"
                        }`}
                      >
                        <span className="text-base font-semibold text-ink">
                          {s.name}
                          {short && <span className="block text-xs font-normal text-ink-mute">Not enough for this</span>}
                        </span>
                        <span className="amount text-base font-bold text-ink">
                          {s.balance === null ? "…" : <Private>{formatUSDC(s.balance)}</Private>}
                        </span>
                      </button>
                    </PrivacyScope.Provider>
                  </li>
                );
              })}
            </ul>
          </div>
        </Sheet>
      )}
    </div>
  );
}
