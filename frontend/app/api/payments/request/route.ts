import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { refuseSuspended } from "@/lib/server/suspension";
import { recordActivity } from "@/lib/server/activity";
import { ownsAccount } from "@/lib/server/accounts";
import { hasBlocked, requestRefusal, safetyFor } from "@/lib/server/safety";

/**
 * POST /api/payments/request - body: { toUsername, amountUsdc, note?, intoAccountId? }
 * Creates a payment request (requester = authed user, payer = toUsername).
 */
export async function POST(req: Request) {
  const requester = await getAuthedUser(req);
  if (!requester) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = refuseSuspended(requester);
  if (limited) return limited;

  const { toUsername, amountUsdc, note, intoAccountId } = await req.json();
  const amount = Number(amountUsdc);
  if (!toUsername || !amount || amount <= 0) {
    return NextResponse.json({ error: "toUsername and positive amountUsdc required" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { data: payer } = await admin
    .from("users")
    .select("id")
    .eq("username", String(toUsername).replace(/^@/, "").toLowerCase())
    .maybeSingle();

  if (!payer) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (payer.id === requester.id) {
    return NextResponse.json({ error: "You can't request from yourself" }, { status: 400 });
  }

  if (await hasBlocked(payer.id, requester.id)) {
    return NextResponse.json({ error: "You can't request money from this person" }, { status: 403 });
  }

  const refusal = await requestRefusal(requester.id, payer.id);
  if (refusal) return NextResponse.json({ error: refusal }, { status: 429 });

  const row = { from_user_id: requester.id, to_user_id: payer.id, amount_usdc: amount, note: note ?? null };
  const into = intoAccountId && (await ownsAccount(requester.id, intoAccountId)) ? intoAccountId : null;
  const insert = (values: object) => admin.from("payment_requests").insert(values).select().single();
  let { data: request, error } = await insert(into ? { ...row, into_account_id: into } : row);
  // Before migration 014 the column is missing: the request still goes out, and the money lands in Main.
  if (into && (error?.code === "PGRST204" || error?.code === "42703")) ({ data: request, error } = await insert(row));

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await recordActivity([
    {
      user_id: payer.id,
      type: "request_received",
      reference_id: request.id,
      actor_id: requester.id,
      amount_usdc: amount,
      note: note ?? null,
    },
    {
      // The requester's own record: "You requested $5 from @payer". Already read, it is their action.
      user_id: requester.id,
      type: "request_sent",
      reference_id: request.id,
      actor_id: payer.id,
      amount_usdc: amount,
      note: note ?? null,
      read: true,
    },
  ]);

  return NextResponse.json({ request });
}

/** GET /api/payments/request - pending requests addressed to the authed user. */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("payment_requests")
    .select("*, from_user:users!payment_requests_from_user_id_fkey(id, username, display_name, avatar_url)")
    .eq("to_user_id", user.id)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const safety = await safetyFor(user.id, (data ?? []).map((r) => r.from_user_id));
  return NextResponse.json({ requests: (data ?? []).map((r) => ({ ...r, ...safety.get(r.from_user_id) })) });
}
