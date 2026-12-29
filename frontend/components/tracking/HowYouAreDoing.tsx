"use client";

import Link from "next/link";
import Private from "@/components/Private";
import { BanknoteIcon, TargetIcon } from "@/components/Icons";
import CategoryIcon from "@/components/charts/CategoryIcon";
import { formatUSDC } from "@/lib/format";
import type { Advice } from "@/lib/advice";

const TONES = {
  good: { heading: "Doing well", mark: "✓", color: "var(--color-pos)" },
  watch: { heading: "Watch out", mark: "!", color: "var(--color-warn)" },
  next: { heading: "Try this next", mark: "", color: "var(--color-accent)" },
} as const;

const LABEL = { sort: "Sort payments", limit: "Set a limit", save: "Go to Accounts" } as const;

const BUTTON = "mt-2.5 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-white active:scale-[0.98] sm:w-auto sm:self-start sm:inline-flex";

function Mark({ action }: { action?: Advice["action"] }) {
  if (action === "limit") return <TargetIcon className="h-4 w-4" />;
  if (action === "save") return <BanknoteIcon className="h-4 w-4" />;
  return <CategoryIcon id="other" className="h-4 w-4" />;
}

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
                    {t.mark || <Mark action={a.action} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{a.title}</p>
                    <p className="text-xs leading-relaxed text-ink-soft">
                      {a.detail.map((w, i) => (typeof w === "number" ? <Private key={i} scope="history">{formatUSDC(w)}</Private> : w))}
                    </p>
                    {a.action &&
                      (a.action === "save" ? (
                        <Link href="/accounts" className={BUTTON}>
                          {LABEL.save}
                        </Link>
                      ) : (
                        <button type="button" onClick={() => onAct(a)} className={BUTTON}>
                          {LABEL[a.action]}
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
