"use client";

import { useState } from "react";
import Sheet from "@/components/Sheet";

export interface PickOption {
  value: string;
  label: string;
  /** A second, quieter line. Searched too. */
  detail?: string;
}

/**
 * A long list you can search, in place of a system dropdown: a field showing the choice, which opens
 * a pop-up with a search box. `trigger` replaces the field where something smaller is needed.
 */
export default function SearchPicker({
  label,
  options,
  value,
  onChange,
  placeholder = "Choose",
  searchLabel = "Search",
  trigger,
  triggerClassName,
}: {
  label: string;
  options: PickOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchLabel?: string;
  trigger?: React.ReactNode;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);

  return (
    <>
      {trigger ? (
        <button type="button" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)} className={triggerClassName}>
          {trigger}
        </button>
      ) : (
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-soft">{label}</span>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className={`truncate ${chosen ? "font-medium text-ink" : "text-ink-mute"}`}>{chosen?.label ?? placeholder}</span>
            <span className="shrink-0 text-xs font-bold text-accent">{chosen ? "Change" : "Search"}</span>
          </button>
        </div>
      )}
      {open && (
        <Results
          label={label}
          options={options}
          value={value}
          searchLabel={searchLabel}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Mounted only while open, so the search starts empty each time. */
function Results({
  label,
  options,
  value,
  searchLabel,
  onPick,
  onClose,
}: {
  label: string;
  options: PickOption[];
  value: string;
  searchLabel: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const found = searchOptions(options, query);

  return (
    <Sheet label={label} busy={false} onClose={onClose}>
      {/* A fixed height, so the pop-up does not jump about as the list narrows. */}
      <div className="flex h-[75dvh] flex-col">
        <div className="space-y-3 p-4 pb-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-ink">{label}</h2>
            <button type="button" onClick={onClose} className="cursor-pointer text-sm font-bold text-accent">
              Close
            </button>
          </div>
          <input
            type="search"
            enterKeyHint="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (found[0]) onPick(found[0].value);
            }}
            className="h-12 w-full rounded-lg border border-line bg-surface-2 px-4 text-base text-ink placeholder:text-ink-mute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {found.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                aria-current={o.value === value}
                onClick={() => onPick(o.value)}
                className={`flex min-h-13 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  o.value === value ? "bg-accent-soft" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[0.9375rem] font-medium text-ink">{o.label}</span>
                  {o.detail && <span className="block truncate text-xs text-ink-mute">{o.detail}</span>}
                </span>
                {o.value === value && <span aria-hidden="true" className="text-sm font-bold text-accent">✓</span>}
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-soft">Nothing matches “{query}”.</li>}
        </ul>
      </div>
    </Sheet>
  );
}

/** Every word typed must appear somewhere; names that start with what was typed come first. */
function searchOptions(options: PickOption[], query: string): PickOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const text = (o: PickOption) => `${o.label} ${o.detail ?? ""}`.toLowerCase();
  const starts = (o: PickOption) => Number(o.label.toLowerCase().startsWith(words[0]));
  return options.filter((o) => words.every((w) => text(o).includes(w))).sort((a, b) => starts(b) - starts(a));
}
