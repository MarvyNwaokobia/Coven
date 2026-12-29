"use client";

import { ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";

const CHIP =
  "min-h-9 cursor-pointer rounded-full border px-3.5 text-xs font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-45";

export function Chip({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`${CHIP} ${on ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

/** A pop-up: from the bottom on phones, centred on wider screens. Cannot be dismissed while busy. */
export default function Sheet({
  label,
  busy,
  onClose,
  children,
}: {
  label: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // Rendered on the body: inside the page it would sit underneath the bottom tab bar on phones.
  return createPortal(
    <div className="fixed inset-x-0 top-[var(--keyboard-top,0px)] bottom-[var(--keyboard,0px)] z-[60] flex transition-[bottom] duration-300 ease-out-soft items-end justify-center sm:items-center" role="presentation">
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" onClick={busy ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="animate-slide-up pb-safe relative flex max-h-[92%] w-full max-w-md flex-col overflow-y-auto rounded-t-2xl bg-surface shadow-e4 sm:rounded-2xl"
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
