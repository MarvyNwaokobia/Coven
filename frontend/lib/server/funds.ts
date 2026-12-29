import { findUSDCBalance } from "@/lib/circle/wallets";

/** Why the wallet cannot pay `amount`, if it cannot. Said before the PIN, not as a failure after it. */
export async function shortOfFunds(walletId: string, userToken: string, amount: number): Promise<string | null> {
  const held = await findUSDCBalance(walletId, userToken);
  return held !== null && amount > Number(held) ? `Not enough money: your wallet holds ${Number(held).toFixed(2)} USDC.` : null;
}
