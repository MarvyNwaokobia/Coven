"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { coverageText, forecast, type Forecastable, type PlansAnswer } from "@/lib/plans";

/**
 * While a plan is being set up: how many of its turns the balance covers, counting every other plan
 * that draws on the same money. `draft` replaces the plan with the same key, if there is one.
 */
export default function Coverage({ draft }: { draft: Omit<Forecastable, "next" | "paused"> }) {
  const [now, setNow] = useState<{ answer: PlansAnswer; at: number } | null>(null);
  useEffect(() => {
    // A nicety: if it cannot be read, the form works without it.
    api<PlansAnswer>("/api/plans")
      .then((answer) => setNow({ answer, at: Date.now() }))
      .catch(() => {});
  }, []);

  if (!now || !(draft.amount > 0)) return null;
  const { pools, plans } = now.answer;
  const covered = forecast(pools, [...plans.filter((p) => p.key !== draft.key), { ...draft, next: now.at, paused: false }]).get(draft.key) ?? 0;
  const enough = draft.times === null ? covered > 2 : covered >= draft.times;
  return (
    <p role="status" className={`text-xs font-bold ${enough ? "text-pos" : "text-accent"}`}>
      {coverageText(covered, draft.times)}
      {plans.some((p) => p.key !== draft.key && !p.paused && p.from === draft.from) && ", after your other plans"}.
    </p>
  );
}
