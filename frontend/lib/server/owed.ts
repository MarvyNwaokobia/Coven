/**
 * Who owes what: unpaid money requests, invoices and shares of open bill splits, both ways round, and
 * reminding the person who owes you. A reminder moves no money.
 */
import { getSupabaseAdmin } from "@/lib/supabase";
import { recordActivity } from "@/lib/server/activity";
import { TrackingError } from "@/lib/server/categories";
import { safetyFor } from "@/lib/server/safety";
import type { Owed, OwedSummary } from "@/lib/owed";
import { isSuspended } from "@/lib/server/suspension";
import { SUSPENDED_MESSAGE } from "@/lib/suspension";

/** One reminder a day for each thing owed. */
const REMIND_EVERY_MS = 24 * 60 * 60 * 1000;

interface Request {
  id: string;
  from_user_id: string;
  to_user_id: string;
  amount_usdc: number;
  note: string | null;
  created_at: string;
}
interface Bill {
  id: string;
  from_user_id: string;
  to_user_id: string;
  total_usdc: number;
  currency?: string | null;
  local_total?: number | string | null;
  items: { name: string }[];
  note: string | null;
  due_date: string | null;
  created_at: string;
}
interface Split {
  id: string;
  creator_id: string;
  circle_id: string | null;
  description: string;
  deadline: string | null;
  created_at: string;
  contract_split_id?: string | null;
}
interface Share {
  split_id: string;
  user_id: string;
  amount_owed_usdc: number;
  paid: boolean;
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** Open invoices; none before migration 030. */
async function bills(column: "from_user_id" | "to_user_id", userId: string): Promise<Bill[]> {
  const { data, error } = await getSupabaseAdmin().from("invoices").select("*").eq(column, userId).eq("status", "open");
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw new Error(error.message);
  return (data ?? []) as Bill[];
}

export async function owedFor(userId: string): Promise<OwedSummary> {
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const requests = (column: "from_user_id" | "to_user_id") =>
    rows<Request>(admin.from("payment_requests").select("*").eq(column, userId).eq("status", "pending").gt("expires_at", now));

  const [asked, asking, mine, shares] = await Promise.all([
    requests("from_user_id"),
    requests("to_user_id"),
    rows<Split>(admin.from("splits").select("*").eq("creator_id", userId).eq("status", "open")),
    rows<Share>(admin.from("split_members").select("*").eq("user_id", userId).eq("paid", false)),
  ]);
  const [billed, toPay] = await Promise.all([bills("from_user_id", userId), bills("to_user_id", userId)]);
  const theirs = shares.length
    ? await rows<Split>(admin.from("splits").select("*").in("id", shares.map((s) => s.split_id)).eq("status", "open"))
    : [];
  const unpaid = mine.length
    ? await rows<Share>(admin.from("split_members").select("*").in("split_id", mine.map((s) => s.id)).eq("paid", false))
    : [];

  type Draft = Omit<Owed, "username" | "avatar" | "remindedAt" | "known" | "warnings">;
  const fromRequest = (r: Request, personId: string): Draft => ({
    kind: "request",
    id: r.id,
    personId,
    amount: Number(r.amount_usdc),
    what: r.note,
    at: r.created_at,
    circleId: null,
    late: false,
  });
  const fromInvoice = (b: Bill, personId: string): Draft => ({
    kind: "invoice",
    id: b.id,
    personId,
    amount: Number(b.total_usdc),
    ...(b.currency ? { local: { currency: b.currency, total: Number(b.local_total) } } : {}),
    what: b.items.map((i) => i.name).join(", "),
    at: b.created_at,
    circleId: null,
    late: false,
    overdue: Boolean(b.due_date && b.due_date < now.slice(0, 10)),
  });
  const fromSplit = (s: Split, share: Share, personId: string): Draft => ({
    kind: "split",
    id: s.id,
    personId,
    amount: Number(share.amount_owed_usdc),
    what: s.description,
    at: s.created_at,
    circleId: s.circle_id,
    late: Boolean(s.deadline && s.deadline < now),
    escrow: Boolean(s.contract_split_id),
  });

  const toYou = [
    ...asked.map((r) => fromRequest(r, r.to_user_id)),
    ...billed.map((b) => fromInvoice(b, b.to_user_id)),
    ...unpaid.filter((m) => m.user_id !== userId).map((m) => fromSplit(mine.find((s) => s.id === m.split_id)!, m, m.user_id)),
  ];
  const byYou = [
    ...asking.map((r) => fromRequest(r, r.from_user_id)),
    ...toPay.map((b) => fromInvoice(b, b.from_user_id)),
    ...theirs.filter((s) => s.creator_id !== userId).map((s) => fromSplit(s, shares.find((m) => m.split_id === s.id)!, s.creator_id)),
  ];

  const ids = [...new Set([...toYou, ...byYou].map((o) => o.personId))];
  const people = ids.length
    ? await rows<{ id: string; username: string; avatar_url: string | null }>(admin.from("users").select("id, username, avatar_url").in("id", ids))
    : [];
  const reminders = toYou.length
    ? await rows<{ user_id: string; reference_id: string; created_at: string }>(
        admin
          .from("activity")
          .select("user_id, reference_id, created_at")
          .eq("actor_id", userId)
          .eq("type", "payment_reminder")
          .gt("created_at", new Date(Date.now() - REMIND_EVERY_MS).toISOString())
      )
    : [];

  const safety = await safetyFor(userId, ids);

  const finish = (list: Draft[]): Owed[] =>
    list
      .flatMap((o) => {
        const person = people.find((p) => p.id === o.personId);
        // A deleted account cannot pay or be paid.
        if (!person || person.username.startsWith("deleted_")) return [];
        const reminded = reminders.find((r) => r.reference_id === o.id && r.user_id === o.personId);
        return [{ ...o, username: person.username, avatar: person.avatar_url ?? null, remindedAt: reminded?.created_at ?? null, ...safety.get(o.personId)! }];
      })
      .sort((a, b) => b.at.localeCompare(a.at));

  return { toYou: finish(toYou), byYou: finish(byYou) };
}

export async function remind(userId: string, what: { id?: unknown; personId?: unknown }): Promise<void> {
  if (await isSuspended(userId)) throw new TrackingError(SUSPENDED_MESSAGE);
  const owed = (await owedFor(userId)).toYou.find((o) => o.id === what.id && o.personId === what.personId);
  if (!owed) throw new TrackingError("That has already been paid or closed");
  if (owed.late) throw new TrackingError("That split is past its deadline, so it can no longer be paid");
  if (owed.remindedAt) throw new TrackingError("You reminded them in the last day");
  const sent = await recordActivity([
    {
      user_id: owed.personId,
      type: "payment_reminder",
      reference_id: owed.id,
      actor_id: userId,
      amount_usdc: owed.amount,
      note: owed.what,
      created_at: new Date().toISOString(),
    },
  ]);
  if (!sent) throw new TrackingError("Reminders are not switched on yet");
}
