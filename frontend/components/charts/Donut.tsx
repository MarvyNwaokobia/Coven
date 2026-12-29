"use client";

import { useState } from "react";
import Private from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import { NEUTRAL } from "@/lib/chartColors";

export interface Slice {
  id: string;
  label: string;
  amount: number;
  color: string;
}

const SHOWN = 5;
const R = 42;
const AROUND = 2 * Math.PI * R;

/** Shares of one total. The five biggest keep their colour; the rest are one slice. */
export default function Donut({ slices, total }: { slices: Slice[]; total: number }) {
  const [picked, setPicked] = useState<string | null>(null);
  const spent = slices.filter((s) => s.amount > 0);
  const rest = spent.slice(SHOWN).reduce((sum, s) => sum + s.amount, 0);
  const shown = rest ? [...spent.slice(0, SHOWN), { id: "rest", label: "Everything else", amount: rest, color: NEUTRAL }] : spent;
  const chosen = shown.find((s) => s.id === picked);
  const percent = (amount: number) => Math.round((amount / total) * 100);

  const gap = shown.length > 1 ? 1.6 : 0;
  const arcs = shown.map((s, i) => {
    const before = shown.slice(0, i).reduce((sum, x) => sum + x.amount, 0);
    return { ...s, length: Math.max(0.5, (s.amount / total) * AROUND - gap), start: (before / total) * AROUND };
  });

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-28 w-28 shrink-0 sm:h-40 sm:w-40">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={`Spending split: ${shown.map((s) => `${s.label} ${percent(s.amount)}%`).join(", ")}`}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-surface-2)" strokeWidth="13" />
          {arcs.map((a) => (
            <circle
              key={a.id}
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={picked === a.id ? 16 : 13}
              strokeDasharray={`${a.length} ${AROUND}`}
              strokeDashoffset={-a.start}
              opacity={picked && picked !== a.id ? 0.35 : 1}
              onClick={() => setPicked(picked === a.id ? null : a.id)}
              className="cursor-pointer transition-all duration-300"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="amount text-sm font-extrabold leading-tight text-ink sm:text-lg">
            <Private scope="history">{formatUSDC(chosen?.amount ?? total)}</Private>
          </p>
          <p className="max-w-[5.5rem] truncate text-[11px] text-ink-mute">{chosen?.label ?? "spent"}</p>
        </div>
      </div>
      <ul className="min-w-0 flex-1">
        {shown.map((s) => (
          <li key={s.id}>
            <button type="button" aria-pressed={picked === s.id} onClick={() => setPicked(picked === s.id ? null : s.id)} className="flex min-h-8 w-full cursor-pointer items-center gap-2 text-left">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-soft">{s.label}</span>
              <span className="amount shrink-0 text-xs font-extrabold text-ink">
                <Private scope="history">{formatUSDC(s.amount)}</Private>
              </span>
              <span className="w-9 shrink-0 text-right text-xs text-ink-mute">{percent(s.amount)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
