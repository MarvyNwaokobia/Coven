"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "@/components/Sheet";
import { useSearchPad } from "@/lib/useSearchPad";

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
  const pad = useSearchPad();
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  // New results start at the top, wherever the list had been scrolled to.
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [query]);

  return (
    <Sheet label={label} busy={false} onClose={onClose}>
      {/* A fixed height, so the pop-up does not jump about as the list narrows. */}
      {/* It may shrink to fit above the keyboard: the search box stays put and only the list scrolls. */}
      <div className="flex h-[75dvh] min-h-0 flex-col overflow-hidden">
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
            ref={field}
            // Ready to type at once. Scrolling the list puts the keyboard away.
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            {...pad}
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
        <ul
          ref={list}
          // Scrolling the results puts the keyboard away, to show more of them.
          onTouchMove={() => field.current?.blur()}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4"
        >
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

/** Every word typed must appear somewhere. A full name or code comes first, then names starting that way. */
function searchOptions(options: PickOption[], query: string): PickOption[] {
  const typed = query.trim().toLowerCase();
  const words = typed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const text = (o: PickOption) => `${o.label} ${o.value} ${o.detail ?? ""}`.toLowerCase();
  const rank = (o: PickOption) => {
    const names = [o.label, o.value, o.detail ?? ""].map((n) => n.toLowerCase());
    if (names.includes(typed)) return 3;
    if (names[0].startsWith(typed)) return 2;
    return names[0].split(/[\s(]+/).some((w) => w.startsWith(words[0])) ? 1 : 0;
  };
  return options.filter((o) => words.every((w) => text(o).includes(w))).sort((a, b) => rank(b) - rank(a));
}
