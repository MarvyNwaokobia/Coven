import { getSupabaseAdmin } from "@/lib/supabase";
import { getCircleUserToken } from "@/lib/circle/wallets";
import { savingsCustodyOf } from "@/lib/server/savings";

interface CircleTransaction {
  id: string;
  state: string;
  sourceAddress?: string;
  amounts?: string[];
  txHash?: string;
  createDate: string;
}

const SETTLED_STATES = new Set(["COMPLETE", "CONFIRMED"]);

/**
 * Our own send/request/split routes record a transfer within five minutes of
 * it being made (see findRecentTransactions). An inbound transfer younger than
 * that is most likely about to be recorded by the sender's confirm, with the
 * sender attached, so it is left alone: backfilling it here first would label
 * it an anonymous "External deposit" and make the sender's own record collide
 * with it on the unique tx_hash. One extra minute covers clock drift.
 *
 * Money from an ordinary outside address (the faucet, a personal wallet) has no
 * confirm to wait for, so it is recorded at once: see outsideSenders.
 */
const RECORDING_GRACE_MS = 6 * 60_000;

/**
 * The senders that no Coven flow can come from. Coven moves money from smart wallets and contracts,
 * so an address with no code that is nobody's Coven wallet is outside. If the chain cannot be asked,
 * none are treated as outside and they wait out the grace period.
 */
async function outsideSenders(addresses: string[]): Promise<Set<string>> {
  const outside = new Set<string>();
  const unique = [...new Set(addresses.map((a) => a.toLowerCase()))];
  if (unique.length === 0) return outside;
  // Stored as Circle wrote them, so match without regard to case.
  const { data: users } = await getSupabaseAdmin()
    .from("users")
    .select("wallet_address")
    .or(unique.map((a) => `wallet_address.ilike.${a.replace(/[^0-9a-fx]/g, "")}`).join(","));
  const coven = new Set((users ?? []).map((u) => u.wallet_address?.toLowerCase()));
  await Promise.all(
    unique
      .filter((address) => !coven.has(address))
      .map(async (address) => {
        try {
          const res = await fetch(process.env.ARC_RPC_URL!, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, "latest"] }),
            signal: AbortSignal.timeout(5000),
          });
          if ((await res.json()).result === "0x") outside.add(address);
        } catch {
          // Unknown: leave it to the grace period.
        }
      })
  );
  return outside;
}

/**
 * Backfills any inbound Circle transfers to this user's wallet that we
 * don't already have a payments row for (matched by tx_hash) - covers
 * external deposits (faucet, another wallet) that never went through our
 * own send/request/split/cashout routes. Payments already recorded by our
 * own flows are skipped automatically since their tx_hash already exists.
 */
export async function syncInboundTransfers(userId: string, walletId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { userToken } = await getCircleUserToken(userId);

  const q = new URLSearchParams({
    walletIds: walletId,
    txType: "INBOUND",
    order: "DESC",
    pageSize: "20",
  });
  const res = await fetch(`https://api.circle.com/v1/w3s/transactions?${q.toString()}`, {
    headers: {
      Authorization: `Bearer ${process.env.CIRCLE_API_KEY}`,
      "X-User-Token": userToken,
    },
  });
  if (!res.ok) return;

  const { data } = await res.json();
  const transactions: CircleTransaction[] = data?.transactions ?? [];
  const oldEnough = Date.now() - RECORDING_GRACE_MS;
  const complete = transactions.filter((t) => t.txHash && SETTLED_STATES.has(t.state));
  const isOld = (t: CircleTransaction) => new Date(t.createDate).getTime() < oldEnough;
  const outside = await outsideSenders(complete.filter((t) => !isOld(t) && t.sourceAddress).map((t) => t.sourceAddress!));
  const settled = complete.filter((t) => isOld(t) || outside.has(t.sourceAddress?.toLowerCase() ?? ""));
  if (settled.length === 0) return;

  const hashes = settled.map((t) => t.txHash!);
  const { data: existing } = await admin.from("payments").select("tx_hash").in("tx_hash", hashes);
  const known = new Set((existing ?? []).map((p) => p.tx_hash));

  // Money coming back from your own savings is not a deposit from outside.
  const { data: saved } = await admin.from("savings_movements").select("tx_hash").in("tx_hash", hashes);
  for (const s of saved ?? []) known.add(s.tx_hash);
  const custody = await savingsCustodyOf(userId);

  const toInsert = settled.filter(
    (t) => !known.has(t.txHash) && !(custody && t.sourceAddress?.toLowerCase() === custody)
  );
  if (toInsert.length === 0) return;

  // Ignore duplicates: a flow may record one of these between the check above and this insert.
  const { data: inserted } = await admin
    .from("payments")
    .upsert(
      toInsert.map((t) => ({
        from_user_id: null,
        to_user_id: userId,
        amount_usdc: Number(t.amounts?.[0] ?? "0"),
        source_chain: "ARC",
        tx_hash: t.txHash,
        status: "completed",
        created_at: t.createDate,
      })),
      { onConflict: "tx_hash", ignoreDuplicates: true }
    )
    .select("id, amount_usdc, created_at");

  if (inserted?.length) {
    await admin.from("activity").insert(
      inserted.map((p) => ({
        user_id: userId,
        type: "payment_received" as const,
        reference_id: p.id,
        actor_id: null,
        amount_usdc: p.amount_usdc,
        note: "External deposit",
        created_at: p.created_at,
      }))
    );
  }
}
