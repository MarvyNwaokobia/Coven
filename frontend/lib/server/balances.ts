/**
 * The wallet's balance right after a transaction, read from the chain at that transaction's block.
 * Reading it, rather than adding up the history, means network fees and anything done outside Coven
 * are counted too.
 */
import { getArcProvider, getUsdcContract, fromUsdcUnits } from "@/lib/contracts";

const AT_ONCE = 5;
// A past balance never changes, so it can be kept for as long as this server instance lives.
const cache = new Map<string, number>();
const CACHE_LIMIT = 5000;

async function balanceAfter(wallet: string, txHash: string): Promise<number | null> {
  const key = `${wallet}:${txHash}`.toLowerCase();
  const known = cache.get(key);
  if (known !== undefined) return known;
  try {
    const receipt = await getArcProvider().getTransactionReceipt(txHash);
    if (!receipt) return null;
    const units = await getUsdcContract().balanceOf(wallet, { blockTag: receipt.blockNumber });
    const balance = Number(fromUsdcUnits(units));
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, balance);
    return balance;
  } catch (e) {
    // History is still useful without the figure.
    console.error("Could not read a past balance:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Rows with `balanceAfter` filled in where the money moved and the chain can say. */
export async function withBalances<T extends { txHash: string | null; status: string }>(
  wallet: string | null | undefined,
  rows: T[]
): Promise<(T & { balanceAfter: number | null })[]> {
  const out = rows.map((r) => ({ ...r, balanceAfter: null as number | null }));
  if (!wallet) return out;
  const wanted = out.filter((r) => r.txHash && r.status !== "failed" && r.status !== "pending");
  for (let i = 0; i < wanted.length; i += AT_ONCE) {
    await Promise.all(
      wanted.slice(i, i + AT_ONCE).map(async (r) => {
        r.balanceAfter = await balanceAfter(wallet, r.txHash!);
      })
    );
  }
  return out;
}
