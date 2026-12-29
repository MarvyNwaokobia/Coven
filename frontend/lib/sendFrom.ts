/** Somewhere a payment can come out of. The id is empty for Main; balance is null while loading. */
export interface Source {
  id: string;
  name: string;
  balance: number | null;
}

/**
 * Whether `amount` can be sent from `source` when the wallet holds `wallet`. `stop` blocks the
 * payment; `note` only tells the sender something. Amounts stay out of the text while hidden.
 */
export function checkAmount(amount: number, source: Source, wallet: number | null, show: (n: number) => string): { stop?: string; note?: string } {
  if (amount <= 0 || wallet === null) return {};
  if (amount > wallet) return { stop: `You only have ${show(wallet)} to send.` };
  if (source.balance === null || amount <= source.balance) return {};
  // An account is a promise about what money is for; Main is only what the others leave.
  if (source.id) return { stop: `${source.name} only holds ${show(source.balance)}.` };
  return { note: "Some of this comes out of your accounts." };
}
