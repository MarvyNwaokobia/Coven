"use client";

import Private from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import type { MonthTotal } from "@/lib/insights";

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;
const named = (month: string, style: "short" | "long") => new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: style });

/** Money in beside money out for six months. Tapping one opens it. */
export default function MonthBars({ trend, selected, onSelect }: { trend: MonthTotal[]; selected: string; onSelect: (month: string) => void }) {
  const top = Math.max(1, ...trend.flatMap((t) => [t.in, t.out]));
  const bar = (value: number, color: string) => (
    <span className="w-2.5 rounded-t-[4px] transition-[height] duration-500" style={{ height: `${value ? Math.max(3, (value / top) * 100) : 0}%`, background: color }} />
  );
  const now = trend.find((t) => t.month === selected);

  return (
    <div>
      <div className="flex gap-4 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--series-3)]" />
          In <strong className="amount text-ink">{money(now?.in ?? 0)}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent)]" />
          Spent <strong className="amount text-ink">{money(now?.out ?? 0)}</strong>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-6 gap-1">
        {trend.map((t) => (
          <button
            key={t.month}
            type="button"
            aria-pressed={t.month === selected}
            aria-label={`Open ${named(t.month, "long")}`}
            onClick={() => onSelect(t.month)}
            className={`cursor-pointer rounded-xl px-1 pb-1.5 pt-2 transition-colors duration-200 ${t.month === selected ? "bg-surface-2" : ""}`}
          >
            <span className="flex h-24 items-end justify-center gap-0.5 border-b border-line lg:h-36">
              {bar(t.in, "var(--series-3)")}
              {bar(t.out, "var(--color-accent)")}
            </span>
            <span className={`mt-1 block text-[11px] ${t.month === selected ? "font-bold text-ink" : "text-ink-mute"}`}>{named(t.month, "short")}</span>
            <span className="amount block truncate text-[10px] text-ink-mute">
              <Private scope="history">${Math.round(t.out).toLocaleString("en-US")}</Private>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
