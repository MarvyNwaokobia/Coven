"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

/** Writes into an input the way typing would, so React hears about it. */
function write(field: HTMLInputElement, value: string, caret: number) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  requestAnimationFrame(() => field.setSelectionRange?.(caret, caret));
}

function press(field: HTMLInputElement, key: string) {
  if (field.disabled || field.readOnly) return;
  const value = field.value;
  let start = field.selectionStart ?? value.length;
  const end = field.selectionEnd ?? value.length;
  if (key === "clear") return write(field, "", 0);
  if (key === "back") {
    if (start === end) start = Math.max(0, start - 1);
    return write(field, value.slice(0, start) + value.slice(end), start);
  }
  const rest = value.slice(0, start) + value.slice(end);
  if (key === "." && rest.includes(".")) return;
  const added = key === "." && start === 0 ? "0." : key;
  const next = value.slice(0, start) + added + value.slice(end);
  // USDC has six decimal places; anything finer cannot be sent.
  if ((next.split(".")[1]?.length ?? 0) > 6) return;
  if (field.maxLength > 0 && next.length > field.maxLength) return;
  write(field, next, start + added.length);
}

/**
 * Coven's own keys for amounts. It serves any input marked data-pad, which also asks the phone not to
 * show its keyboard. The pad reports its height in --keyboard, so pop-ups and pages make room for it.
 */
export default function NumberPad() {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  const hold = useRef(0);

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
      clearTimeout(hold.current);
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
      className="animate-slide-up fixed inset-x-0 bottom-0 z-[70] touch-manipulation select-none rounded-t-3xl border-t border-line bg-surface px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-e4"
    >
      <div className="mx-auto max-w-sm">
        <div className="flex justify-end">
          <button type="button" onClick={() => field.blur()} className="min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold text-accent">
            Done
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={k === "back" ? "Delete" : k === "." ? "Decimal point" : k}
              onClick={() => press(field, k)}
              // Holding delete empties the field.
              onPointerDown={k === "back" ? () => (hold.current = window.setTimeout(() => press(field, "clear"), 600)) : undefined}
              onPointerUp={() => clearTimeout(hold.current)}
              onPointerLeave={() => clearTimeout(hold.current)}
              className="amount flex h-14 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-2xl font-bold text-ink transition-[scale,background-color] duration-100 active:scale-90 active:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
      </div>
    </div>,
    document.body
  );
}
