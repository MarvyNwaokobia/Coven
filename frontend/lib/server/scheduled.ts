import { getSupabaseAdmin } from "@/lib/supabase";
import { isCategory } from "@/lib/categories";
import { following, type Scheduled } from "@/lib/schedule";
import { missingTable, TrackingError } from "@/lib/server/categories";

const NOT_SET_UP = "Scheduled money is not set up yet.";
const MOST = 30;

interface Row {
  id: string;
  name: string;
  to_username: string | null;
  amount_usdc: number | string | null;
  category: string | null;
  every: "week" | "month";
  next_date: string;
  day_of_month: number;
}

const refuse = (error: { code?: string; message?: string } | null) => {
  if (missingTable(error)) throw new TrackingError(NOT_SET_UP);
  if (error) throw new Error(error.message);
};

/** Soonest first. Null before migration 019. */
export async function scheduledFor(userId: string): Promise<Scheduled[] | null> {
  const { data, error } = await getSupabaseAdmin().from("scheduled_payments").select("*").eq("user_id", userId).order("next_date", { ascending: true });
  if (missingTable(error)) return null;
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    to: r.to_username,
    amount: r.amount_usdc === null ? null : Number(r.amount_usdc),
    category: r.category,
    every: r.every,
    nextDate: String(r.next_date).slice(0, 10),
  }));
}

export async function addScheduled(userId: string, body: Record<string, unknown>): Promise<void> {
  const name = String(body.name ?? "").trim().slice(0, 40);
  if (!name) throw new TrackingError("Give it a name, such as Rent");
  const every = body.every;
  if (every !== "week" && every !== "month") throw new TrackingError("Choose every week or every month");
  const date = String(body.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new TrackingError("Pick the first date");
  }
  const amount = body.amount === null || body.amount === "" || body.amount === undefined ? null : Math.round(Number(body.amount) * 1e6) / 1e6;
  if (amount !== null && !(amount > 0 && amount <= 1e9)) throw new TrackingError("Enter an amount above zero");
  const category = body.category ?? null;
  if (category !== null && !isCategory(category)) throw new TrackingError("Pick a category from the list");

  const admin = getSupabaseAdmin();
  const to = String(body.to ?? "").trim().replace(/^@/, "").toLowerCase() || null;
  if (to) {
    const { data } = await admin.from("users").select("id").eq("username", to).maybeSingle();
    if (!data) throw new TrackingError(`Nobody on Coven is called @${to}`);
    if (data.id === userId) throw new TrackingError("That is you. Leave the username empty for a reminder.");
    if (amount === null) throw new TrackingError("Enter how much to send them");
  }
  const existing = await scheduledFor(userId);
  if (existing === null) throw new TrackingError(NOT_SET_UP);
  if (existing.length >= MOST) throw new TrackingError(`You can keep up to ${MOST}. Remove one first.`);
  const { error } = await admin.from("scheduled_payments").insert({
    user_id: userId,
    name,
    to_username: to,
    amount_usdc: amount,
    category,
    every,
    next_date: date,
    day_of_month: Number(date.slice(8)),
  });
  refuse(error);
}

/** Moves one on to its next turn. `from` is the turn being settled, so a repeated tap cannot skip two. */
export async function settleScheduled(userId: string, body: Record<string, unknown>): Promise<void> {
  const admin = getSupabaseAdmin();
  const id = String(body.id ?? "");
  const { data, error } = await admin.from("scheduled_payments").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  refuse(error);
  if (!data) throw new TrackingError("That was not found");
  const row = data as Row;
  const date = String(row.next_date).slice(0, 10);
  if (body.from && body.from !== date) return;
  refuse((await admin.from("scheduled_payments").update({ next_date: following(date, row.every, row.day_of_month) }).eq("user_id", userId).eq("id", id)).error);
}

export async function removeScheduled(userId: string, id: string): Promise<void> {
  refuse((await getSupabaseAdmin().from("scheduled_payments").delete().eq("user_id", userId).eq("id", id)).error);
}
