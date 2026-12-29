"use client";

import { Input } from "@/components/ui";
import { CATEGORIES, MAX_DETAIL } from "@/lib/categories";

/** Pick what a payment was for. Tapping the chosen one again clears it. With `onDetail`, Other asks what it was. */
export default function CategoryChips({
  value,
  onChange,
  row = false,
  detail = "",
  onDetail,
}: {
  value: string | null;
  onChange: (category: string | null) => void;
  row?: boolean;
  detail?: string;
  onDetail?: (detail: string) => void;
}) {
  return (
    <>
    {/* In a row they swipe sideways, to leave room where the keyboard is up. */}
    <div role="group" aria-label="Category" className={row ? "-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] [&>*]:shrink-0" : "flex flex-wrap gap-2"}>
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={value === c.id}
          onClick={() => onChange(value === c.id ? null : c.id)}
          className={`min-h-10 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-[background-color,border-color,color,scale] duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            value === c.id ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink-soft hover:border-line-strong"
          }`}
        >
          {c.label}
        </button>
      ))}
    </div>
    {value === "other" && onDetail && (
      <div className="mt-2">
        <Input aria-label="What was it? (optional)" placeholder="What was it? (optional)" value={detail} maxLength={MAX_DETAIL} onChange={(e) => onDetail(e.target.value)} />
      </div>
    )}
    </>
  );
}
