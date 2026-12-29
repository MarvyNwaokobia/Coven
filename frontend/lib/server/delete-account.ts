/**
 * Deleting an account. It is refused while anything of value or owed to others is tied to it, since
 * afterwards the person can no longer sign in to reach it. What is private is removed; records other
 * people also rely on stay, with the name taken off.
 */
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase";
import { findUSDCBalance, getCircleUserToken } from "@/lib/circle/wallets";
import { listPositions, savingsVaultAddress } from "@/lib/server/savings";
import { missingTable, TrackingError } from "@/lib/server/categories";

const NOT_SET_UP = "Account deletion is not set up yet. Email us and we will do it for you.";
/** Below this there is nothing that can usefully be sent. */
const DUST = 0.01;

export interface Blocker {
  what: string;
  how: string;
  href: string;
}

export interface Leaver {
  id: string;
  username: string;
  circle_wallet_id: string | null;
  wallet_address: string | null;
}

export const usernameHash = (username: string) => createHash("sha256").update(username.toLowerCase()).digest("hex");

/** True when `username` belonged to someone who deleted their account. */
export async function isRetired(username: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().from("retired_usernames").select("hash").eq("hash", usernameHash(username));
  if (error && !missingTable(error)) throw new Error(error.message);
  return Boolean(data?.length);
}

export async function deletionReady(): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from("retired_usernames").select("hash").limit(1);
  if (missingTable(error)) return false;
  if (error) throw new Error(error.message);
  return true;
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (missingTable(error)) return [];
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** What still has to be dealt with first. Anything that cannot be checked counts against deleting. */
export async function blockersFor(user: Leaver): Promise<Blocker[]> {
  const admin = getSupabaseAdmin();
  const blockers: Blocker[] = [];

  if (user.circle_wallet_id) {
    const balance = await getCircleUserToken(user.id)
      .then(({ userToken }) => findUSDCBalance(user.circle_wallet_id!, userToken))
      .catch(() => null);
    if (balance === null) blockers.push({ what: "Your balance could not be checked", how: "Try again in a few minutes.", href: "/home" });
    else if (Number(balance) >= DUST) blockers.push({ what: "There is money in your wallet", how: "Send it or cash it out first.", href: "/send" });
  }

  if (savingsVaultAddress() && user.wallet_address) {
    const held = await listPositions(user.wallet_address, new Map())
      .then((list) => list.some((p) => p.balance > 0))
      .catch(() => null);
    if (held === null) blockers.push({ what: "Your locks and goals could not be checked", how: "Try again in a few minutes.", href: "/savings" });
    else if (held) blockers.push({ what: "There is money in your locks or goals", how: "Take it out first.", href: "/savings" });
  }

  const memberships = await rows<{ goal_id: string }>(admin.from("goal_members").select("goal_id").eq("user_id", user.id));
  if (memberships.length) {
    const open = await rows(admin.from("circle_goals").select("id").eq("status", "open").in("id", memberships.map((m) => m.goal_id)));
    if (open.length) blockers.push({ what: "You are in a circle goal that is still open", how: "It needs your approval to pay out. Finish or dissolve it first.", href: "/circles" });
  }

  const mine = await rows(admin.from("splits").select("id").eq("creator_id", user.id).eq("status", "open"));
  if (mine.length) blockers.push({ what: "A bill split you made is still open", how: "Wait for it to finish, or cancel it.", href: "/circles" });

  const shares = await rows<{ split_id: string; refunded_at: string | null }>(
    admin.from("split_members").select("split_id, refunded_at").eq("user_id", user.id).eq("paid", true)
  );
  if (shares.length) {
    const splits = await rows<{ id: string; status: string; contract_split_id: string | null }>(
      admin.from("splits").select("id, status, contract_split_id").in("id", shares.map((s) => s.split_id))
    );
    const waiting = splits.some(
      (s) => s.contract_split_id && (s.status === "open" || (s.status === "cancelled" && !shares.find((m) => m.split_id === s.id)?.refunded_at))
    );
    if (waiting) blockers.push({ what: "Money you paid into a split has not settled", how: "Wait for it to finish, or claim your refund.", href: "/circles" });
  }

  const payouts = await rows(admin.from("offramp_payouts").select("id").eq("user_id", user.id).in("status", ["pending", "processing"]));
  if (payouts.length) blockers.push({ what: "A cash out is still on its way", how: "Wait until it arrives.", href: "/history" });

  return blockers;
}

/** Private to the person, so removed outright. Entries come before the accounts they belong to. */
const PRIVATE = [
  "profile_details",
  "payment_categories",
  "budgets",
  "budget_extras",
  "business_profiles",
  "cash_expenses",
  "scheduled_payments",
  "alerts_sent",
  "auto_saves",
  "nearby_presence",
  "account_schedules",
  "account_entries",
  "accounts",
  "savings_positions",
  "push_subscriptions",
  "circle_members",
  "blocks",
  "circle_invites",
  "activity",
];

export async function deleteAccount(user: Leaver, typed: unknown): Promise<void> {
  if (String(typed ?? "").trim().replace(/^@/, "").toLowerCase() !== user.username.toLowerCase()) {
    throw new TrackingError("Type your username exactly to confirm");
  }
  if (!(await deletionReady())) throw new TrackingError(NOT_SET_UP);
  const blockers = await blockersFor(user);
  if (blockers.length) throw new TrackingError(blockers[0].what + ". " + blockers[0].how);

  const admin = getSupabaseAdmin();
  const must = async (query: PromiseLike<{ error: { code?: string; message?: string } | null }>) => {
    const { error } = await query;
    if (error && !missingTable(error)) throw new Error(error.message);
  };

  // First, so the name can never be free even if something below fails.
  await must(admin.from("retired_usernames").upsert({ hash: usernameHash(user.username) }, { onConflict: "hash" }));
  for (const table of PRIVATE) await must(admin.from(table).delete().eq("user_id", user.id));
  await must(admin.from("friendships").delete().eq("user_id", user.id));
  await must(admin.from("friendships").delete().eq("friend_id", user.id));
  // Cash out records are kept; the bank details are not.
  await must(admin.from("offramp_payouts").update({ bank_account_id: null }).eq("user_id", user.id));
  await must(admin.from("bank_accounts").delete().eq("user_id", user.id));
  await must(admin.from("payment_requests").update({ status: "cancelled" }).eq("from_user_id", user.id).eq("status", "pending"));
  await must(admin.from("payment_requests").update({ status: "cancelled" }).eq("to_user_id", user.id).eq("status", "pending"));
  await must(admin.from("invoices").update({ status: "cancelled" }).eq("from_user_id", user.id).eq("status", "open"));
  await must(admin.from("invoices").update({ status: "cancelled" }).eq("to_user_id", user.id).eq("status", "open"));
  // Other people's reminders to pay this person become plain reminders.
  await must(admin.from("scheduled_payments").update({ to_username: null }).eq("to_username", user.username));

  const pictures = await admin.storage.from("avatars").list(user.id);
  if (pictures.data?.length) await admin.storage.from("avatars").remove(pictures.data.map((f) => `${user.id}/${f.name}`));

  await must(
    admin
      .from("users")
      .update({
        username: `deleted_${user.id.replace(/-/g, "").slice(0, 12)}`,
        display_name: null,
        phone: null,
        email: null,
        avatar_url: null,
        bio: null,
        referred_by: null,
        circle_wallet_id: null,
        wallet_address: null,
        deleted_at: new Date().toISOString(),
      })
      .eq("id", user.id)
  );

  // Last: until here they can still sign in and try again.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) console.error("Account emptied but the sign-in was not removed:", user.id, error.message);
}
