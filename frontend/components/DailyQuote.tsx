"use client";

import { useEffect, useState } from "react";
import { BanknoteIcon } from "@/components/Icons";
import { quoteOfTheDay } from "@/lib/quotes";

export default function DailyQuote() {
  // Set after mount: the server's "today" can differ from this device's.
  const [quote, setQuote] = useState("");
  useEffect(() => {
    // Checked again on return, so an app left open overnight shows the new day's tip.
    const show = () => setQuote(quoteOfTheDay());
    show();
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, []);
  if (!quote) return null;
  return (
    <p className="flex animate-fade-in items-center gap-3 rounded-full border-[1.5px] border-accent bg-accent-soft py-2 pl-2 pr-4 text-[0.8125rem] font-bold text-ink shadow-e2">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[color:var(--on-accent,#fff)]">
        <BanknoteIcon className="h-4 w-4" />
      </span>
      <span className="sr-only">Today&apos;s money tip: </span>
      <span className="min-w-0">{quote}</span>
    </p>
  );
}
