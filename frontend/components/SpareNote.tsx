import { formatUSDC } from "@/lib/format";
import { spareOf, type Account } from "@/lib/accounts";

/** Said before the PIN, so the extra amount set aside is never a surprise. */
export default function SpareNote({ accounts, amount }: { accounts: Pick<Account, "name" | "spendSave">[]; amount: number }) {
  const into = accounts.find((a) => a.spendSave);
  const spare = into ? spareOf(amount, into.spendSave!) : 0;
  if (!into || spare <= 0) return null;
  return (
    <p className="text-xs text-ink-soft">
      Then <strong className="text-ink">{formatUSDC(spare)}</strong> from Main goes into {into.name}.
    </p>
  );
}
