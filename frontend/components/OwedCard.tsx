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
    <section aria-label="Who owes what" className="grid grid-cols-2 gap-2">
      {(
        [
          ["Owed to you", data.toYou, "/owed", ""],
          ["You owe", data.byYou, "/owed?you", waiting ? `${waiting} to pay` : ""],
        ] as const
      ).map(([title, list, href, note]) => (
        <Link
          key={title}
          href={href}
          className={`rounded-3xl border bg-surface p-4 shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${note ? "border-warn-line" : "border-transparent"}`}
        >
          <span className="block text-xs text-ink-mute">{title}</span>
          <span className="amount mt-0.5 block text-lg font-extrabold text-ink">{formatUSDC(owedTotal(list))}</span>
          <span className={`block text-xs font-semibold ${note ? "text-warn" : "text-ink-mute"}`}>{note || (list.length ? "See who" : "Nothing")}</span>
        </Link>
      ))}
    </section>
  );
}
