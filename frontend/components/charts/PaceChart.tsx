"use client";

import { useState, type PointerEvent } from "react";
import Private from "@/components/Private";
import { formatUSDC } from "@/lib/format";
import { running } from "@/lib/insights";

const money = (n: number) => <Private scope="history">{formatUSDC(n)}</Private>;

/** Spending adding up through the month, over the month before. Drag across it to read a day. */
export default function PaceChart({ daily, before, upTo, names }: { daily: number[]; before: number[]; upTo: number; names: [string, string] }) {
  const [day, setDay] = useState<number | null>(null);
  const now = running(daily).slice(0, upTo);
  const then = running(before);
  const length = daily.length;
  const top = Math.max(now.at(-1) ?? 0, then.at(-1) ?? 0) || 1;
  const x = (i: number) => (i / (length - 1)) * 100;
  const y = (v: number) => 44 - (v / top) * 40;
  const line = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(" ");

  function read(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setDay(Math.min(length - 1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (length - 1)))));
  }

  const at = day ?? upTo - 1;
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft" aria-live="polite">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-[var(--color-accent)]" />
          {names[0]} <strong className="amount text-ink">{at < upTo ? money(now[at] ?? 0) : "–"}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-ink-mute" />
          {names[1]} <strong className="amount text-ink">{money(then[Math.min(at, then.length - 1)] ?? 0)}</strong>
        </span>
        <span className="ml-auto text-ink-mute">day {at + 1}</span>
      </div>
      <p className="mt-3 text-right text-[11px] text-ink-mute">top line {money(top)}</p>
      <div className="relative mt-1 h-32 touch-pan-y lg:h-44" onPointerDown={read} onPointerMove={read} onPointerLeave={() => setDay(null)}>
        <svg viewBox="0 0 100 44" preserveAspectRatio="none" className="h-full w-full overflow-visible" role="img" aria-label={`Spending through ${names[0]} compared with ${names[1]}`}>
          {[4, 24, 44].map((g) => (
            <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={line(then)} fill="none" stroke="var(--color-ink-mute)" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {now.length > 1 && <path d={`${line(now)} L${x(now.length - 1)} 44 L0 44 Z`} fill="var(--color-accent)" opacity="0.14" />}
          <path d={line(now)} fill="none" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {day !== null && <line x1={x(day)} x2={x(day)} y1="0" y2="44" stroke="var(--color-line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {at < now.length && (
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--color-accent)] ring-2 ring-surface"
            style={{ left: `${x(at)}%`, top: `${(y(now[at]) / 44) * 100}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-mute">
        <span>1</span>
        <span>{Math.ceil(length / 2)}</span>
        <span>{length}</span>
      </div>
    </div>
  );
}
