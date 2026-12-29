"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pressKey } from "@/lib/amountKeys";
import { useTouch } from "@/lib/useTouch";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

function Keys({ onKey }: { onKey: (key: string) => void }) {
  const hold = useRef(0);
  const release = () => clearTimeout(hold.current);
  useEffect(() => release, []);
  return (
    <div className="grid touch-manipulation select-none grid-cols-3 gap-2">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === "back" ? "Delete" : k === "." ? "Decimal point" : k}
          onClick={() => onKey(k)}
          // Holding delete empties the field.
          onPointerDown={k === "back" ? () => (hold.current = window.setTimeout(() => onKey("clear"), 600)) : undefined}
          onPointerUp={release}
          onPointerLeave={release}
          className="amount flex h-12 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-xl font-bold text-ink transition-[scale,background-color] duration-100 active:scale-90 active:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {k === "back" ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5h11v14H9l-6-7z" />
              <path d="m11.5 9.5 5 5m0-5-5 5" />
            </svg>
          ) : (
            k
          )}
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
  const next = pressKey(field.value, key, field.selectionStart ?? length, field.selectionEnd ?? length);
  if (next.value === field.value) return;
  if (field.maxLength > 0 && next.value.length > field.maxLength) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, next.value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  requestAnimationFrame(() => field.setSelectionRange?.(next.caret, next.caret));
}

/**
 * The keys for smaller amount fields, in pop-ups and forms: any input marked data-pad, which also
 * asks the phone not to show its keyboard. The pad reports its height in --keyboard, so pop-ups and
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
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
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
  return createPortal(
    <div
      ref={pad}
      role="group"
      aria-label="Number pad"
      // Touching the pad must not take focus from the field being filled.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      className="animate-slide-up fixed inset-x-0 bottom-0 z-[70] rounded-t-3xl border-t border-line bg-surface px-4 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-e4"
    >
      <div className="mx-auto max-w-sm">
        <div className="flex justify-end">
          <button type="button" onClick={() => field.blur()} className="min-h-9 cursor-pointer rounded-full px-4 text-sm font-bold text-accent">
            Done
          </button>
        </div>
        <Keys onKey={(k) => press(field, k)} />
      </div>
    </div>,
    document.body
  );
}
