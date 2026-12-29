"use client";

import Link from "next/link";
import Private from "@/components/Private";
import { ChevronRightIcon } from "@/components/Icons";
import { formatUSDC } from "@/lib/format";
import type { Advice } from "@/lib/advice";

const TONES = {
  good: { heading: "Doing well", mark: "✓", color: "var(--color-pos)" },
  watch: { heading: "Watch out", mark: "!", color: "var(--color-warn)" },
  next: { heading: "Try this next", mark: "→", color: "var(--color-accent)" },
} as const;

const LABEL = { sort: "Sort them", limit: "Set it", save: "Open Accounts" } as const;

export default function HowYouAreDoing({ advice, onAct }: { advice: Advice[]; onAct: (advice: Advice) => void }) {
  return (
    <div className="space-y-4">
      {(["watch", "good", "next"] as const).map((tone) => {
        const items = advice.filter((a) => a.tone === tone);
        if (!items.length) return null;
        const t = TONES[tone];
        return (
          <div key={tone}>
            <h3 className="mb-2 text-xs font-bold" style={{ color: t.color }}>
              {t.heading}
            </h3>
            <ul className="space-y-2">
              {items.map((a) => (
                <li key={a.title} className="flex gap-3 rounded-2xl bg-surface-2 p-3">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black" style={{ color: t.color, background: `color-mix(in srgb, ${t.color} 18%, transparent)` }}>
                    {t.mark}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{a.title}</p>
                    <p className="text-xs leading-relaxed text-ink-soft">
                      {a.detail.map((w, i) => (typeof w === "number" ? <Private key={i} scope="history">{formatUSDC(w)}</Private> : w))}
                    </p>
                    {a.action &&
                      (a.action === "save" ? (
                        <Link href="/accounts" className="mt-1.5 inline-flex min-h-8 items-center gap-1 text-xs font-bold text-accent">
                          {LABEL.save}
                          <ChevronRightIcon className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        <button type="button" onClick={() => onAct(a)} className="mt-1.5 inline-flex min-h-8 cursor-pointer items-center gap-1 text-xs font-bold text-accent">
                          {LABEL[a.action]}
                          <ChevronRightIcon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
