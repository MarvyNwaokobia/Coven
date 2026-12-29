"use client";

import { useId, useState } from "react";
import Private, { EyeToggle } from "@/components/Private";
import { formatUSDC } from "@/lib/format";

export interface PickerOption {
  /** Empty for Main. */
  id: string;
  name: string;
  /** What it holds; left out where that is not known. */
  balance?: number;
  disabled?: boolean;
}

/**
 * Choosing an account as a set of tiles, so every name and balance is in view and one tap picks it.
 * With `compact`, only the current choice shows until "Change" is tapped, for places with little room.
 */
export default function AccountPicker({
  label,
  options,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  options: PickerOption[];
  value: string;
  onChange: (id: string) => void;
  compact?: boolean;
}) {
  const name = useId();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.id === value);

  const amount = (o: PickerOption) =>
    o.balance === undefined ? null : <Private scope={o.id || "main"}>{formatUSDC(o.balance)}</Private>;

  if (compact && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line/40 bg-surface px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="min-w-0">
          <span className="block text-[0.6875rem] font-semibold text-ink-mute">{label}</span>
          <span className="block truncate text-sm font-bold text-ink">
            {chosen?.name} {chosen?.balance !== undefined && <span className="amount font-semibold text-ink-soft">· {amount(chosen)}</span>}
          </span>
        </span>
        <span className="text-xs font-bold text-accent">Change</span>
      </button>
    );
  }

  return (
    <fieldset>
      <legend className="mb-2 text-xs font-semibold text-ink-soft">{label}</legend>
      {chosen?.balance !== undefined && (
        <div className="-mt-9 mb-1 flex justify-end">
          <EyeToggle scope={chosen.id || "main"} className="text-ink" />
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <label key={o.id} className={o.disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"}>
            <input
              type="radio"
              name={name}
              className="peer sr-only"
              checked={o.id === value}
              disabled={o.disabled}
              onChange={() => {
                onChange(o.id);
                setOpen(false);
              }}
              // Tapping the current choice does not "change" it, but should still close the list.
              onClick={() => setOpen(false)}
            />
            <span className="flex min-h-16 flex-col justify-center rounded-xl border border-line/40 bg-surface px-3 py-2 transition-colors duration-200 peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:ring-1 peer-checked:ring-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
              <span className="truncate text-xs font-semibold text-ink-soft">{o.name}</span>
              {o.balance !== undefined && <span className="amount truncate text-sm font-extrabold text-ink">{amount(o)}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
