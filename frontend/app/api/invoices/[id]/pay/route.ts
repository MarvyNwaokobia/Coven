import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { resolveAndVerifyRecentTransfer } from "@/lib/circle/wallets";
import { recordActivity } from "@/lib/server/activity";
import { TrackingError } from "@/lib/server/categories";
import { payableInvoice } from "@/lib/server/invoices";
import { isUniqueViolation, paymentHashRecorded, TRANSFER_ALREADY_RECORDED, verificationFailureStatus } from "@/lib/server/payments";

/**
 * POST /api/invoices/[id]/pay - records payment of an invoice, after the PIN challenge from
 * /api/circle/transfer-challenge ({ kind: "invoice", invoiceId }) has settled.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const payer = await getAuthedUser(req);
  if (!payer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!payer.circle_wallet_id) return NextResponse.json({ error: "Wallet not provisioned" }, { status: 400 });
  const { id } = await params;

  let invoice: Awaited<ReturnType<typeof payableInvoice>>;
  try {
    invoice = await payableInvoice(payer.id, id);
  } catch (e) {
    if (e instanceof TrackingError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
  const { row, amount, seller } = invoice;
  if (!(amount > 0)) return NextResponse.json({ error: "Approve the payment first" }, { status: 409 });

  let txHash: string | null;
  try {
    const result = await resolveAndVerifyRecentTransfer({
      userId: payer.id,
      walletId: payer.circle_wallet_id,
      destinationAddress: seller.wallet_address,
      amountUsdc: amount,
      isRecorded: paymentHashRecorded,
    });
    txHash = result.txHash;
  } catch (e) {
    console.error("Invoice payment verification failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Transfer could not be verified" }, { status: verificationFailureStatus(e) });
  }

  const admin = getSupabaseAdmin();
  const note = row.note ?? row.items.map((i) => i.name).join(", ").slice(0, 100);
  const { data: payment, error } = await admin
    .from("payments")
    .insert({ from_user_id: payer.id, to_user_id: seller.id, amount_usdc: amount, note, source_chain: "ARC", tx_hash: txHash, status: "completed" })
    .select()
    .single();
  if (error || !payment) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: TRANSFER_ALREADY_RECORDED }, { status: 409 });
    return NextResponse.json({ error: error?.message ?? "Could not record the payment" }, { status: 500 });
  }

  // The money has gone, so this stands even if the sender cancelled a moment ago.
  await admin.from("invoices").update({ status: "paid", payment_id: payment.id }).eq("id", id);
  await recordActivity([
    { user_id: seller.id, type: "invoice_paid", reference_id: id, actor_id: payer.id, amount_usdc: amount, note },
    { user_id: payer.id, type: "payment_sent", reference_id: payment.id, actor_id: payer.id, amount_usdc: amount, note, read: true },
  ]);
  return NextResponse.json({ payment });
}
