"use client";

import { useState } from "react";
import CategoryChips from "@/components/CategoryChips";
import { OVERALL } from "@/lib/categories";
import Sheet from "@/components/Sheet";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { categoryLabel } from "@/lib/categories";
import type { Budget } from "@/lib/budgets";
import { formatUSDC } from "@/lib/format";

export type BudgetAction = { kind: "limit"; category: string | null } | { kind: "extra"; category: string };

/** Sets a category's monthly limit, or adds room to it for this month. */
export default function BudgetSheet({
  action,
  budgets,
  month,
  onClose,
  onSaved,
}: {
  action: BudgetAction;
  budgets: Budget[];
  month: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState(action.category);
  const current = budgets.find((b) => b.category === category);
  const [amount, setAmount] = useState(action.kind === "limit" && current ? String(current.limit) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = parseFloat(amount) || 0;

  function choose(next: string | null) {
    setCategory(next);
    setAmount(String(budgets.find((b) => b.category === next)?.limit ?? ""));
  }

  async function save(limit: number | null) {
    setBusy(true);
    setError("");
    try {
      if (action.kind === "extra") await api("/api/budgets", { method: "POST", json: { category, month, amount: value } });
      else await api("/api/budgets", { method: "PUT", json: { category, limit } });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <Sheet label="Monthly limit" busy={busy} onClose={onClose}>
      <div className="space-y-4 p-5">
        <div>
          <p className="text-base font-bold text-ink">
            {action.kind === "extra" ? `More for ${categoryLabel(category!)} this month` : category ? `Monthly limit for ${categoryLabel(category)}` : "Set a monthly limit"}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {action.kind === "extra"
              ? "This month only. Next month goes back to your usual limit."
              : "We tell you when you reach 80% and 100%. Nothing is ever blocked."}
          </p>
        </div>
        {action.kind === "limit" && action.category === null && (
          <div className="space-y-2">
            <button
              type="button"
              aria-pressed={category === OVERALL}
              onClick={() => choose(category === OVERALL ? null : OVERALL)}
              className={`min-h-11 w-full cursor-pointer rounded-full border px-4 text-sm font-bold ${category === OVERALL ? "border-brand bg-brand text-white" : "border-line-strong bg-surface text-ink"}`}
            >
              All spending, one limit
            </button>
            <CategoryChips value={category} onChange={choose} />
          </div>
        )}
        {category && (
          <>
            <Input
              label={action.kind === "extra" ? "How much more?" : "Most to spend each month"}
              prefix="$"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              hint={action.kind === "extra" && current ? `Limit now ${formatUSDC(current.limit + current.extra)}` : undefined}
            />
            {error && <Alert>{error}</Alert>}
            <Button fullWidth size="lg" loading={busy} disabled={!value} onClick={() => save(value)}>
              {action.kind === "extra" ? "Add it" : "Save limit"}
            </Button>
            {action.kind === "limit" && current && (
              <Button fullWidth variant="secondary" disabled={busy} onClick={() => save(null)}>
                Remove limit
              </Button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
