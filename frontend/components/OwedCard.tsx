"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { owedTotal, type OwedSummary } from "@/lib/owed";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import { useCached } from "@/lib/useCached";

/** The one place Home shows what is unpaid, either way. Paying and declining happen on the next screen. */
export default function OwedCard({ userId }: { userId?: string }) {
  const [data, setData] = useCached<OwedSummary | null>("owed", null);
  const [again, setAgain] = useState(0);
  useActivityRealtime(userId, () => setAgain((n) => n + 1));
  useEffect(() => {
    if (!userId) return;
    api<OwedSummary>("/api/owed").then(setData).catch(() => {});
  }, [userId, setData, again]);

  if (!data?.toYou?.length && !data?.byYou?.length) return null;
  const waiting = data.byYou.length;
  return (
    // One box, like the actions above it, with a side for each direction.
    <section aria-label="Who owes what" className="grid grid-cols-2 divide-x divide-line rounded-3xl bg-surface p-1.5 shadow-e1">
      {(
        [
          ["Owed to you", data.toYou, "/owed", ""],
          ["You owe", data.byYou, "/owed?you", waiting ? `${waiting} to pay` : ""],
        ] as const
      ).map(([title, list, href, note]) => (
        <Link
          key={title}
          href={href}
          className="min-w-0 px-4 py-3 text-center transition-colors duration-200 first:rounded-l-2xl last:rounded-r-2xl hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="block text-xs text-ink-mute">{title}</span>
          <span className="amount mt-0.5 block text-lg font-extrabold text-ink">{formatUSDC(owedTotal(list))}</span>
          <span className={`block text-xs font-semibold ${note ? "text-warn" : "text-ink-mute"}`}>{note || (list.length ? "See who" : "Nothing")}</span>
        </Link>
      ))}
    </section>
  );
}
