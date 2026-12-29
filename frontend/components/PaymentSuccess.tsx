"use client";

import PersonAvatar from "@/components/PersonAvatar";
import { useEffect } from "react";
import { CheckCircleIcon } from "./Icons";
import { formatUSDC } from "@/lib/format";

/**
 * Full-screen confirmation when a payment lands. Auto-dismisses, but the
 * button is there from the first frame so nobody has to wait it out.
 */
export default function PaymentSuccess({
  username,
  amount,
  warning,
  onDone,
}: {
  username: string;
  amount: number;
  /** Something to read before leaving; the screen then stays until dismissed. */
  warning?: string;
  onDone: () => void;
}) {
  useEffect(() => {
    if (warning) return;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone, warning]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-in fixed inset-0 z-50 flex flex-col items-center justify-center hero px-6 text-center"
    >
      <div className="relative">
        <div className="ripple absolute inset-0" aria-hidden="true" />
        <PersonAvatar username={username} size={88} ring={false} />
        <span
          aria-hidden="true"
          className="on-hero-solid animate-scale-in absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full shadow-e2"
          style={{ animationDelay: "260ms" }}
        >
          <CheckCircleIcon className="h-5 w-5" />
        </span>
      </div>

      <p
        className="amount animate-fade-up mt-8 text-4xl font-extrabold tracking-tight"
        style={{ animationDelay: "120ms" }}
      >
        {formatUSDC(amount)}
      </p>
      <p
        className="animate-fade-up mt-2 text-sm font-medium text-white/70"
        style={{ animationDelay: "180ms" }}
      >
        Sent to <span className="font-bold text-white">@{username}</span>
      </p>

      {warning && <p className="mt-4 max-w-xs text-sm font-medium text-white">{warning}</p>}

      <button
        onClick={onDone}
        className="on-hero-solid animate-fade-up mt-10 min-h-13 w-full max-w-xs cursor-pointer rounded-full text-base font-bold shadow-e2 transition-[translate,scale] duration-200 ease-out-soft active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        style={{ animationDelay: "300ms" }}
      >
        Done
      </button>
    </div>
  );
}
