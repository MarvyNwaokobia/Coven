"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OPEN_AMOUNT_PAD, pressKey, typeKey } from "@/lib/amountKeys";
import { useTouch } from "@/lib/useTouch";
import { correction, loadWords, suggestions, wordBefore, Words } from "@/lib/autocorrect";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];
const LETTERS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "@#_.-+()?!", "'\"/,:;$%&"];

/** One key design for letters and numbers, so the two keyboards line up and look alike. */
const KEY =
  "relative flex h-13 cursor-pointer touch-none items-center justify-center rounded-xl bg-surface-2 font-semibold text-ink shadow-e1 transition-[scale,background-color] duration-100 before:absolute before:-inset-x-[3px] before:-inset-y-[5px] active:scale-90 active:bg-accent-soft active:duration-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function BackIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5h11v14H9l-6-7z" />
      <path d="m11.5 9.5 5 5m0-5-5 5" />
    </svg>
  );
}

/**
 * A key acts the moment a finger lands on it, so quick two-thumb typing loses nothing: waiting for a
 * "click" drops the second finger. A click with no pointer behind it is a keyboard or screen reader.
 */
const onPress = (act: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => e.button === 0 && act(),
  onClick: (e: React.MouseEvent) => e.detail === 0 && act(),
});

/** Delete: once on touch, then again and again while held. */
function useRepeat(act: () => void) {
  const timer = useRef(0);
  const latest = useRef(act);
  latest.current = act;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const again = (wait: number) => {
    timer.current = window.setTimeout(() => {
      latest.current();
      again(70);
    }, wait);
  };
  const press = onPress(() => {
    stop();
    act();
  });
  return {
    onClick: press.onClick,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      press.onPointerDown(e);
      again(450);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  };
}

/** Whether the next letter typed into `field` should start as a capital, the way phones do it. */
function wantsCapital(field: HTMLInputElement) {
  const mode = field.getAttribute("autocapitalize");
  if (field.dataset.pad !== "text" || mode === "none" || mode === "off") return false;
  return field.value === "" || (mode === "words" ? /\s$/ : /[.!?]\s$/).test(field.value);
}

/** Sentences are corrected; names, usernames and searches are left exactly as typed. */
function corrects(field: HTMLInputElement) {
  const mode = field.getAttribute("autocapitalize");
  return field.dataset.pad === "text" && field.getAttribute("autocorrect") !== "off" && !["none", "off", "words"].includes(mode ?? "");
}

let words: Words | undefined;
/** Words the writer took back after a correction, or picked as typed. */
const kept = new Set<string>();
/** The last correction, so one Delete can take it back. */
let undo: { field: HTMLInputElement; value: string; before: string; caret: number; word: string } | undefined;

/** The three choices above the keys. The height stays the same whether or not there are any. */
function Suggestions({ field }: { field: HTMLInputElement }) {
  const [offered, setOffered] = useState<string[]>([]);
  useEffect(() => {
    let timer = 0;
    const work = () => setOffered(words ? suggestions(field.value, field.selectionStart ?? field.value.length, words) : []);
    const changed = () => {
      clearTimeout(timer);
      timer = window.setTimeout(work, 90);
    };
    loadWords().then((loaded) => {
      words = loaded;
      changed();
    }, () => {});
    field.addEventListener("input", changed);
    document.addEventListener("selectionchange", changed);
    return () => {
      clearTimeout(timer);
      field.removeEventListener("input", changed);
      document.removeEventListener("selectionchange", changed);
    };
  }, [field]);

  const pick = (choice: string) => {
    const caret = field.selectionStart ?? field.value.length;
    const typed = wordBefore(field.value, caret);
    if (choice === typed) kept.add(typed.toLowerCase());
    const next = field.value.slice(0, caret - typed.length) + choice + " " + field.value.slice(caret);
    write(field, next, caret - typed.length + choice.length + 1);
    undo = undefined;
  };
  return (
    <div role="group" aria-label="Suggestions" className="-mt-1.5 mb-1.5 flex h-10 items-stretch divide-x divide-line">
      {offered.map((choice, i) => (
        <button key={choice} type="button" onClick={() => pick(choice)} className="min-w-0 flex-1 cursor-pointer truncate px-2 text-lg text-ink active:bg-surface-2">
          {i === 0 && offered.length > 1 ? `“${choice}”` : choice}
        </button>
      ))}
    </div>
  );
}

/** Coven's letters. Shift capitalises one letter; tapped twice it stays on. */
function Letters({ field, onKey, onEnter }: { field: HTMLInputElement; onKey: (key: string) => void; onEnter: () => void }) {
  const search = field.dataset.pad === "search";
  const [symbols, setSymbols] = useState(false);
  const [shift, setShift] = useState<"off" | "once" | "lock">("off");
  const deleting = useRepeat(() => onKey("back"));
  const rows = symbols ? SYMBOLS : LETTERS;
  useEffect(() => {
    setSymbols(false);
    setShift(wantsCapital(field) ? "once" : "off");
  }, [field]);
  const type = (k: string) => {
    onKey(shift === "off" || symbols ? k : k.toUpperCase());
    // The field already holds the new letter, so this looks at what comes next.
    if (shift !== "lock") setShift(wantsCapital(field) ? "once" : "off");
  };
  return (
    <div className="touch-manipulation select-none space-y-2.5">
      {corrects(field) && <Suggestions field={field} />}
      {rows.map((row, i) => (
        <div key={i} className="flex justify-center gap-1.5">
          {i === 2 && !symbols && (
            <button
              type="button"
              aria-label={shift === "lock" ? "Caps lock on" : "Shift"}
              aria-pressed={shift !== "off"}
              {...onPress(() => setShift((s) => (s === "off" ? "once" : s === "once" ? "lock" : "off")))}
              className={`${KEY} mr-1 w-[13%] shrink-0 ${shift === "off" ? "" : "!bg-accent !text-[color:var(--on-accent,#fff)]"}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill={shift === "off" ? "none" : "currentColor"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M12 4 4 12h4v6h8v-6h4z" />
                {shift === "lock" && <path d="M8 21.5h8" />}
              </svg>
            </button>
          )}
          {Array.from(row, (k) => (
            <button key={k} type="button" {...onPress(() => type(k))} className={`${KEY} min-w-0 flex-1 text-[1.375rem] ${i ? "max-w-[9.5%]" : ""}`}>
              {shift !== "off" && !symbols ? k.toUpperCase() : k}
            </button>
          ))}
          {i === 2 && (
            <button type="button" aria-label="Delete" {...deleting} className={`${KEY} ml-1 w-[13%] shrink-0`}>
              <BackIcon />
            </button>
          )}
        </div>
      ))}
      <div className="flex gap-1.5">
        <button type="button" {...onPress(() => setSymbols((s) => !s))} className={`${KEY} w-[18%] text-base`}>
          {symbols ? "abc" : "123"}
        </button>
        <button type="button" aria-label="Space" {...onPress(() => type(" "))} className={`${KEY} flex-1 text-sm text-ink-mute`}>
          space
        </button>
        {!search && (
          <button type="button" aria-label="Full stop" {...onPress(() => type("."))} className={`${KEY} w-[11%] text-[1.375rem]`}>
            .
          </button>
        )}
        <button type="button" onClick={onEnter} className={`${KEY} w-[26%] !bg-accent text-base !text-[color:var(--on-accent,#fff)]`}>
          {search ? "Search" : "Done"}
        </button>
      </div>
    </div>
  );
}

function Keys({ onKey, decimal = true }: { onKey: (key: string) => void; decimal?: boolean }) {
  const deleting = useRepeat(() => onKey("back"));
  return (
    <div className="grid touch-manipulation select-none grid-cols-3 gap-1.5">
      {KEYS.map((k) => (k === "." && !decimal ? (
        <span key={k} />
      ) : (
        <button
          key={k}
          type="button"
          aria-label={k === "back" ? "Delete" : k === "." ? "Decimal point" : k}
          {...(k === "back" ? deleting : onPress(() => onKey(k)))}
          className={`${KEY} amount text-2xl`}
        >
          {k === "back" ? <BackIcon /> : k}
        </button>
      )))}
    </div>
  );
}

const TRAY =
  "fixed inset-x-0 bottom-0 rounded-t-3xl border-t border-line bg-surface px-1.5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-e4 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";

const typedInto = () => Boolean(document.activeElement?.matches("input:not([readonly]), textarea"));

/**
 * The keys for an amount screen. They rise from the bottom carrying the screen's button (`children`),
 * and leave room behind them so nothing stays covered. Tapping the handle puts them away; they also
 * step aside while a note is typed. Elsewhere than phones there are no keys, only the button.
 */
export function AmountPad({ value, onChange, children }: { value: string; onChange: (value: string) => void; children?: ReactNode }) {
  const touch = useTouch();
  const tray = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(true);
  const [typing, setTyping] = useState(false);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(0);
  const up = wanted && !typing && ready;
  // Holding delete fires after a delay, by which time `value` may be old.
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (!touch) return;
    // Two frames: one to place it below the screen, one to start it rising.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setReady(true))));
    let timer = 0;
    const focus = () => {
      clearTimeout(timer);
      // A moment's wait, so the page has finished moving focus.
      timer = window.setTimeout(() => setTyping(typedInto()), 60);
    };
    const open = () => setWanted(true);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", focus);
    window.addEventListener(OPEN_AMOUNT_PAD, open);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", focus);
      window.removeEventListener(OPEN_AMOUNT_PAD, open);
      setReady(false);
    };
  }, [touch]);

  useEffect(() => {
    if (!touch || !tray.current) return;
    const watch = new ResizeObserver(() => setHeight(tray.current?.offsetHeight ?? 0));
    watch.observe(tray.current);
    return () => watch.disconnect();
  }, [touch]);

  if (!touch) return <>{children}</>;
  return (
    <>
      {/* In the page while the keys are away; otherwise it rides on top of them. */}
      {!up && children}
      <div aria-hidden="true" style={{ height: up ? height : 0 }} />
      {createPortal(
        <div ref={tray} inert={!up} className={`${TRAY} z-50 ${up ? "translate-y-0" : "translate-y-full"}`}>
          <button type="button" aria-label="Put the keys away" onClick={() => setWanted(false)} className="flex h-6 w-full cursor-pointer items-center justify-center">
            <span className="h-1.5 w-10 rounded-full bg-line-strong" />
          </button>
          <div className="mx-auto max-w-md space-y-2">
            <div role="group" aria-label="Number pad">
              <Keys onKey={(k) => onChange(pressKey(latest.current, k).value)} />
            </div>
            {up && children && <div className="px-2.5">{children}</div>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/** Writes into an input the way typing would, so React hears about it. */
function write(field: HTMLInputElement, value: string, caret: number) {
  if (value === field.value || (field.maxLength > 0 && value.length > field.maxLength)) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.setSelectionRange?.(caret, caret);
  requestAnimationFrame(() => field.setSelectionRange?.(caret, caret));
  return true;
}

/** Puts right the word before the cursor, as it is finished. */
function correct(field: HTMLInputElement) {
  const caret = field.selectionStart ?? field.value.length;
  const better = words && corrects(field) ? correction(field.value, caret, words, kept) : null;
  if (!better) return;
  const typed = wordBefore(field.value, caret);
  const before = field.value;
  const value = before.slice(0, caret - typed.length) + better + before.slice(caret);
  if (write(field, value, caret - typed.length + better.length)) undo = { field, value, before, caret, word: typed.toLowerCase() };
}

function press(field: HTMLInputElement, key: string) {
  if (field.disabled || field.readOnly) return;
  if (" .,!?".includes(key)) correct(field);
  // Delete straight after a correction takes it back, and that word is then left alone.
  if (key === "back" && undo?.field === field && field.value.replace(/[ .,!?]$/, "") === undo.value) {
    kept.add(undo.word);
    write(field, undo.before, undo.caret);
    undo = undefined;
    return;
  }
  const length = field.value.length;
  // Account and phone numbers are digits kept as typed: a leading zero matters.
  const apply = field.dataset.pad === "search" || field.dataset.pad === "text" || field.dataset.pad === "digits" ? typeKey : pressKey;
  const next = apply(field.value, key, field.selectionStart ?? length, field.selectionEnd ?? length);
  write(field, next.value, next.caret);
}

/**
 * Coven's keyboard for any input marked data-pad, which also asks the phone not to show its own:
 * letters for data-pad="search" or "text", otherwise the number keys for amounts in pop-ups and forms. The pad reports its height in --keyboard, so pop-ups and
 * pages make room for it instead of being covered.
 */
export default function NumberPad() {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  // The last field served, kept while the keyboard slides away.
  const [last, setLast] = useState<HTMLInputElement | null>(null);
  const [up, setUp] = useState(false);
  const shown = field ?? last;

  useEffect(() => {
    if (field) {
      setLast(field);
      // Two frames: one to put it below the screen, one to start it rising.
      let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setUp(true))));
      return () => cancelAnimationFrame(frame);
    }
    setUp(false);
    const timer = setTimeout(() => setLast(null), 300);
    return () => clearTimeout(timer);
  }, [field]);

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
    const frame = requestAnimationFrame(() => {
      if (field.closest('[role="dialog"]')) return field.scrollIntoView({ block: "center", behavior: "smooth" });
      // Far enough that a button under the field clears the keys too.
      const over = field.getBoundingClientRect().bottom + 80 - (window.innerHeight - height);
      if (over > 0) window.scrollBy({ top: over, behavior: "smooth" });
    });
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

  if (!shown) return null;
  const search = shown.dataset.pad === "search";
  const letters = search || shown.dataset.pad === "text";
  // What the phone's Search key would do: act on the first result, then put the keyboard away.
  const submit = () => {
    correct(shown);
    if (search) shown.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    // A field that is its whole form, like the help question, is sent by Done.
    if (shown.dataset.enter === "submit") shown.form?.requestSubmit();
    shown.blur();
  };
  return createPortal(
    <div
      ref={pad}
      role="group"
      aria-label={letters ? "Keyboard" : "Number pad"}
      // Touching the pad must not take focus from the field being filled.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      // Both keyboards share one tray: same edge, spacing and key size.
      className={`fixed inset-x-0 bottom-0 z-[70] rounded-t-3xl border-t border-line bg-surface px-1.5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-e4 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
        up ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
    >
      <div className="mx-auto max-w-md">
        {letters ? (
          <Letters field={shown} onKey={(k) => press(shown, k)} onEnter={submit} />
        ) : (
          <>
            <div className="-mt-2 flex justify-end">
              <button type="button" onClick={() => shown.blur()} className="min-h-10 cursor-pointer rounded-full px-4 text-base font-bold text-accent">
                Done
              </button>
            </div>
            <Keys decimal={shown.dataset.pad !== "digits"} onKey={(k) => press(shown, k)} />
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
