import { formatUSDC } from "@/lib/format";
import { api } from "@/lib/api-client";
import { spareOf, type Account } from "@/lib/accounts";

/** Keeps a payment that has gone through from setting money aside. */
export const skipSpare = (paymentId: string) => api("/api/accounts/spend", { json: { paymentId, skipSpare: true } });

/** Said before the PIN, so the extra amount set aside is never a surprise, and can be left out this once. */
export default function SpareNote({
  accounts,
  amount,
  skip,
  onSkip,
}: {
  accounts: Pick<Account, "name" | "spendSave">[];
  amount: number;
  skip: boolean;
  onSkip: (skip: boolean) => void;
}) {
  const into = accounts.find((a) => a.spendSave);
  const spare = into ? spareOf(amount, into.spendSave!) : 0;
  if (!into || spare <= 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
      <p className="min-w-0 text-xs text-ink-soft">
        {skip ? (
          `Nothing goes into ${into.name} this time.`
        ) : (
          <>
            Then <strong className="text-ink">{formatUSDC(spare)}</strong>{" "}
            from Main goes into {into.name}.
          </>
        )}
      </p>
      <button
        type="button"
        aria-pressed={skip}
        onClick={() => onSkip(!skip)}
        className="min-h-9 shrink-0 cursor-pointer rounded-full px-2 text-xs font-bold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {skip ? "Set it aside" : "Skip this time"}
      </button>
    </div>
  );
}
