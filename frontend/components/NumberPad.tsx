"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pressKey, typeKey } from "@/lib/amountKeys";
import { useTouch } from "@/lib/useTouch";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

const LETTERS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "@_.-+()", "&'/,"];

const KEY =
  "flex h-11 cursor-pointer items-center justify-center rounded-xl bg-surface-2 font-semibold text-ink transition-[scale,background-color] duration-100 active:scale-90 active:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function BackIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5h11v14H9l-6-7z" />
      <path d="m11.5 9.5 5 5m0-5-5 5" />
    </svg>
  );
}

/** Press and hold to empty the field. */
function useHold(onHeld: () => void) {
  const hold = useRef(0);
  const release = () => clearTimeout(hold.current);
  useEffect(() => release, []);
  return { onPointerDown: () => (hold.current = window.setTimeout(onHeld, 600)), onPointerUp: release, onPointerLeave: release };
}

/** Coven's letters, for search boxes. Lower case only: searches ignore case. */
function Letters({ onKey, onSearch }: { onKey: (key: string) => void; onSearch: () => void }) {
  const [symbols, setSymbols] = useState(false);
  const holding = useHold(() => onKey("clear"));
  const rows = symbols ? SYMBOLS : LETTERS;
  return (
    <div className="touch-manipulation select-none space-y-2">
      {rows.map((row, i) => (
        <div key={row} className="flex justify-center gap-1">
          {Array.from(row, (k) => (
            <button key={k} type="button" onClick={() => onKey(k)} className={`${KEY} min-w-0 flex-1 text-lg ${i ? "max-w-[9.5%]" : ""}`}>
              {k}
            </button>
          ))}
          {i === rows.length - 1 && (
            <button type="button" aria-label="Delete" onClick={() => onKey("back")} {...holding} className={`${KEY} ml-1 w-[14%] shrink-0`}>
              <BackIcon />
            </button>
          )}
        </div>
      ))}
      <div className="flex gap-1">
        <button type="button" onClick={() => setSymbols((s) => !s)} className={`${KEY} w-[18%] text-sm`}>
          {symbols ? "abc" : "123"}
        </button>
        <button type="button" aria-label="Space" onClick={() => onKey(" ")} className={`${KEY} flex-1 text-xs text-ink-mute`}>
          space
        </button>
        <button type="button" onClick={onSearch} className={`${KEY} w-[24%] !bg-accent text-sm !text-[color:var(--on-accent)]`}>
          Search
        </button>
      </div>
    </div>
  );
}

function Keys({ onKey }: { onKey: (key: string) => void }) {
  const holding = useHold(() => onKey("clear"));
  return (
    <div className="grid touch-manipulation select-none grid-cols-3 gap-2">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === "back" ? "Delete" : k === "." ? "Decimal point" : k}
          onClick={() => onKey(k)}
          {...(k === "back" ? holding : {})}
          className="amount flex h-12 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-xl font-bold text-ink transition-[scale,background-color] duration-100 active:scale-90 active:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {k === "back" ? <BackIcon /> : k}
        </button>
      ))}
    </div>
  );
}

/**
 * The keys as part of an amount screen: they take their own space in the page, so they never cover
 * the note or the button. Only on phones; elsewhere the amount is typed into its field.
 */
export function AmountPad({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const touch = useTouch();
  // Holding delete fires after a delay, by which time `value` may be old.
  const latest = useRef(value);
  latest.current = value;
  if (!touch) return null;
  return (
    <div role="group" aria-label="Number pad" className="mx-auto max-w-sm">
      <Keys onKey={(k) => onChange(pressKey(latest.current, k).value)} />
    </div>
  );
}

/** Writes into an input the way typing would, so React hears about it. */
function press(field: HTMLInputElement, key: string) {
  if (field.disabled || field.readOnly) return;
  const length = field.value.length;
  const apply = field.dataset.pad === "search" ? typeKey : pressKey;
  const next = apply(field.value, key, field.selectionStart ?? length, field.selectionEnd ?? length);
  if (next.value === field.value) return;
  if (field.maxLength > 0 && next.value.length > field.maxLength) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, next.value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  requestAnimationFrame(() => field.setSelectionRange?.(next.caret, next.caret));
}

/**
 * Coven's keyboard for any input marked data-pad, which also asks the phone not to show its own:
 * letters for data-pad="search", otherwise the number keys for amounts in pop-ups and forms. The pad reports its height in --keyboard, so pop-ups and
 * pages make room for it instead of being covered.
 */
export default function NumberPad() {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  const pad = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const current = () => {
      const el = document.activeElement;
      return el instanceof HTMLInputElement && el.hasAttribute("data-pad") ? el : null;
    };
    const check = () => setField(current());
    // After focusout the next field is not focused yet, so look a moment later.
    const later = () => setTimeout(check, 0);
    check();
    // A field can be focused before it is marked: on first load the page does not yet know it is a phone.
    const marked = new MutationObserver(check);
    marked.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-pad"] });
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      marked.disconnect();
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);

  useEffect(() => {
    if (!field || !pad.current) return;
    const root = document.documentElement;
    const height = pad.current.offsetHeight;
    root.style.setProperty("--keyboard", `${height}px`);
    root.style.setProperty("--keyboard-top", "0px");
    // Room to scroll the field and the button under it clear of the pad.
    document.body.style.paddingBottom = `${height}px`;
    const frame = requestAnimationFrame(() => field.scrollIntoView({ block: "center", behavior: "smooth" }));
    // A field that is removed, by a closing pop-up or a new page, does not always say it lost focus.
    const gone = new MutationObserver(() => !field.isConnected && setField(null));
    gone.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      gone.disconnect();
      root.style.setProperty("--keyboard", "0px");
      document.body.style.paddingBottom = "";
    };
  }, [field]);

  if (!field) return null;
  const search = field.dataset.pad === "search";
  // What the phone's Search key would do: act on the first result, then put the keyboard away.
  const submit = () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    field.blur();
  };
  return createPortal(
    <div
      ref={pad}
      role="group"
      aria-label={search ? "Keyboard" : "Number pad"}
      // Touching the pad must not take focus from the field being filled.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      className={`animate-slide-up fixed inset-x-0 bottom-0 z-[70] border-t border-line bg-surface pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-e4 ${search ? "rounded-t-2xl px-1.5 pt-2" : "rounded-t-3xl px-4 pt-1"}`}
    >
      {search ? (
        <div className="mx-auto max-w-md">
          <Letters onKey={(k) => press(field, k)} onSearch={submit} />
        </div>
      ) : (
        <div className="mx-auto max-w-sm">
          <div className="flex justify-end">
            <button type="button" onClick={() => field.blur()} className="min-h-9 cursor-pointer rounded-full px-4 text-sm font-bold text-accent">
              Done
            </button>
          </div>
          <Keys onKey={(k) => press(field, k)} />
        </div>
      )}
    </div>,
    document.body
  );
}
