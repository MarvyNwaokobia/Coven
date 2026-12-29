/** Somewhere a payment can come out of. The id is empty for Main; balance is null while loading. */
export interface Source {
  id: string;
  name: string;
  balance: number | null;
}

/**
 * Why `amount` cannot be sent from `source` when the wallet holds `wallet`, if it cannot. Nothing
 * over the balance on screen gets as far as the PIN. `show` keeps amounts out while they are hidden.
 */
export function checkAmount(amount: number, source: Source, wallet: number | null, show: (n: number) => string): { stop?: string } {
  if (amount <= 0 || wallet === null) return {};
  if (amount > wallet) return { stop: `You only have ${show(wallet)} to send.` };
  if (source.balance === null || amount <= source.balance) return {};
  const elsewhere = source.id ? "" : " Pick an account to send more.";
  return { stop: `${source.name} only holds ${show(source.balance)}.${elsewhere}` };
}
