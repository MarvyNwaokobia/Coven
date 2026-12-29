import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { resolveAndVerifyRecentTransfer } from "@/lib/circle/wallets";
import { recordActivity } from "@/lib/server/activity";
import { formatUSDC } from "@/lib/format";
import {
  isUniqueViolation,
  paymentHashRecorded,
  TRANSFER_ALREADY_RECORDED,
  verificationFailureStatus,
} from "@/lib/server/payments";
import { fillFromPayment } from "@/lib/server/accounts";

/**
 * POST /api/payments/[requestId]/pay - one-tap pay on a pending request.
 * The client must have already run a PIN challenge via
 * /api/circle/transfer-challenge ({ kind: "request", requestId }) before
 * calling this - we verify the resulting transaction settled first.
 *
 * Body: { amountUsdc? } when the payer chose their own amount. Paying less leaves the
 * rest of the request open; paying the amount or more settles it.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ requestId: string }> }
) {
  const payer = await getAuthedUser(req);
  if (!payer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { requestId } = await params;
  const admin = getSupabaseAdmin();

  const { data: request } = await admin
    .from("payment_requests")
    .select("*")
    .eq("id", requestId)
    .maybeSingle();

  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  if (request.to_user_id !== payer.id) {
    return NextResponse.json({ error: "This request is not addressed to you" }, { status: 403 });
  }
  if (request.status !== "pending") {
    return NextResponse.json({ error: `Request is ${request.status}` }, { status: 409 });
  }

  const { data: requester } = await admin
    .from("users")
    .select("id, username, wallet_address")
    .eq("id", request.from_user_id)
    .single();

  if (!requester?.wallet_address || !payer.circle_wallet_id) {
    return NextResponse.json({ error: "Wallet not provisioned" }, { status: 400 });
  }

  const asked = Number(request.amount_usdc);
  const chosen = (await req.json().catch(() => ({})))?.amountUsdc;
  const amount = chosen === undefined ? asked : Math.round(Number(chosen) * 1e6) / 1e6;
  if (!(amount > 0)) return NextResponse.json({ error: "Enter an amount above zero" }, { status: 400 });
  // Less than a cent left over is not worth keeping open.
  const left = Math.round((asked - amount) * 1e6) / 1e6;
  const settled = left < 0.01;

  let txHash: string | null;
  try {
    const result = await resolveAndVerifyRecentTransfer({
      userId: payer.id,
      walletId: payer.circle_wallet_id,
      destinationAddress: requester.wallet_address,
      amountUsdc: amount,
      isRecorded: paymentHashRecorded,
    });
    txHash = result.txHash;
  } catch (e) {
    console.error("Request payment verification failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Transfer could not be verified" },
      { status: verificationFailureStatus(e) }
    );
  }

  const { data: payment, error: paymentError } = await admin
    .from("payments")
    .insert({
      from_user_id: payer.id,
      to_user_id: requester.id,
      amount_usdc: amount,
      note: request.note,
      source_chain: "ARC",
      tx_hash: txHash,
      status: "completed",
    })
    .select()
    .single();

  // One transfer settles one request. If this hash is already recorded, leave the request
  // pending instead of marking it paid against a payment that belongs to something else.
  if (paymentError || !payment) {
    if (isUniqueViolation(paymentError)) {
      return NextResponse.json({ error: TRANSFER_ALREADY_RECORDED }, { status: 409 });
    }
    return NextResponse.json({ error: paymentError?.message ?? "Could not record the payment" }, { status: 500 });
  }

  await admin
    .from("payment_requests")
    .update(settled ? { status: "paid", payment_id: payment.id } : { amount_usdc: left })
    .eq("id", requestId);

  await fillFromPayment(requester.id, request.into_account_id, payment.id, amount);

  await recordActivity([
    {
      user_id: requester.id,
      type: "request_paid",
      reference_id: requestId,
      actor_id: payer.id,
      amount_usdc: amount,
      note: settled ? request.note : `Part payment, ${formatUSDC(left)} still owed`,
    },
    {
      user_id: payer.id,
      type: "payment_sent",
      reference_id: payment.id,
      actor_id: payer.id,
      amount_usdc: amount,
      note: request.note,
    },
  ]);

  return NextResponse.json({ payment });
}
