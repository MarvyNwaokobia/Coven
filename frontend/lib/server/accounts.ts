/**
 * Server side of accounts. An account is bookkeeping over the user's one wallet: its balance is the
 * sum of its entries, and no money moves on-chain. All sums are done in whole micro-USDC.
 */
import { getSupabaseAdmin } from "@/lib/supabase";
import { fillThreshold, loadDetails } from "@/lib/server/profile";
import { getCircleUserToken, getUSDCBalance } from "@/lib/circle/wallets";
import { recordActivity } from "@/lib/server/activity";
import { sendOnce } from "@/lib/server/alerts";
import { MISSES_BEFORE_PAUSE, type Forecastable, type PlanView } from "@/lib/plans";
import { isSavingsAccount, ROUND_TO, spareOf, type SpendSave, MAX_ACCOUNTS, SCHEDULE_EVERY, scheduleChoices, type Schedule, type ScheduleEvery, SAVINGS_ACCOUNT, STARTER_ACCOUNTS, type AccountsSummary, type AutoType, type EntryType } from "@/lib/accounts";

export class AccountError extends Error {}

interface AccountRow {
  id: string;
  user_id: string;
  name: string;
  auto_type: AutoType;
  auto_value: number | string;
  auto_since: string | null;
  created_at: string;
  /** Absent until migration 031 is run. */
  spend_rule?: "none" | "round" | "percent";
  spend_value?: number | string;
  spend_since?: string | null;
}

interface EntryRow {
  id: string;
  user_id: string;
  account_id: string;
  amount_usdc: number | string;
  type: EntryType;
  payment_id: string | null;
  created_at: string;
}

const micro = (usdc: number | string) => Math.round(Number(usdc) * 1e6);
const usdc = (m: number) => m / 1e6;
const now = () => new Date().toISOString();

/** True when migration 013 has not been run on this database. */
const missingTable = (error: { code?: string } | null) => error?.code === "42P01" || error?.code === "PGRST205";

async function loadRows(userId: string): Promise<{ accounts: AccountRow[]; entries: EntryRow[] } | null> {
  const admin = getSupabaseAdmin();
  const [a, e] = await Promise.all([
    admin.from("accounts").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    admin.from("account_entries").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
  ]);
  if (missingTable(a.error) || missingTable(e.error)) return null;
  if (a.error || e.error) throw new Error((a.error ?? e.error)!.message);
  return { accounts: (a.data ?? []) as AccountRow[], entries: (e.data ?? []) as EntryRow[] };
}

async function requireRows(userId: string) {
  const rows = await loadRows(userId);
  if (!rows) throw new AccountError("Accounts are not switched on yet");
  return rows;
}

const balanceOf = (entries: EntryRow[], accountId: string) =>
  entries.reduce((sum, e) => (e.account_id === accountId ? sum + micro(e.amount_usdc) : sum), 0);

/**
 * Splits money that has arrived into the accounts that have an automatic rule, oldest account first,
 * never giving out more than arrived. Run before reading or changing accounts, so it covers every
 * way money can come in. Running it twice adds nothing.
 */
export async function applyAutoFunding(userId: string): Promise<void> {
  const rows = await loadRows(userId);
  if (!rows) return;
  const rules = rows.accounts.filter((a) => a.auto_type !== "none" && a.auto_since);
  if (rules.length === 0) return;

  // With "only my salary" on, smaller payments stay in Main.
  const smallest = micro(fillThreshold(await loadDetails(userId)));
  const since = Math.min(...rules.map((a) => Date.parse(a.auto_since!)));
  const admin = getSupabaseAdmin();
  const { data: payments } = await admin
    .from("payments")
    .select("id, amount_usdc, created_at")
    .eq("to_user_id", userId)
    .eq("status", "completed")
    .gte("created_at", new Date(since).toISOString())
    .order("created_at", { ascending: true });

  const done = rows.entries.filter((e) => e.type === "auto");
  for (const payment of payments ?? []) {
    const arrived = Date.parse(payment.created_at);
    const total = micro(payment.amount_usdc);
    if (total < smallest) continue;
    const mine = done.filter((e) => e.payment_id === payment.id);
    let left = total - mine.reduce((sum, e) => sum + micro(e.amount_usdc), 0);

    for (const account of rules) {
      if (left <= 0) break;
      if (arrived < Date.parse(account.auto_since!) || mine.some((e) => e.account_id === account.id)) continue;
      const wanted =
        account.auto_type === "percent" ? Math.floor((total * Number(account.auto_value)) / 100) : micro(account.auto_value);
      const share = Math.min(wanted, left);
      if (share <= 0) continue;
      const { error } = await admin.from("account_entries").insert({
        user_id: userId,
        account_id: account.id,
        amount_usdc: usdc(share),
        type: "auto",
        payment_id: payment.id,
        created_at: now(),
      });
      // 23505: another request split this payment first.
      if (error && error.code !== "23505") throw new Error(error.message);
      left -= share;
    }
  }
}

const spendSaveOf = (a: AccountRow): SpendSave | null =>
  a.spend_rule === "round" || a.spend_rule === "percent" ? { rule: a.spend_rule, value: Number(a.spend_value) } : null;

/** A payment Main could not cover is tried again for this long, then left alone. */
const SPARE_FOR = 86400_000;

/**
 * Leaves one payment out of saving when you pay. An entry of nothing marks it as dealt with, and
 * undoes anything already set aside for it.
 */
export async function skipSpendSaving(userId: string, paymentId: unknown): Promise<void> {
  const rows = await loadRows(userId);
  const account = rows?.accounts.find((a) => spendSaveOf(a));
  if (!account) return;
  const admin = getSupabaseAdmin();
  const { data: payment } = await admin.from("payments").select("id, from_user_id").eq("id", String(paymentId)).maybeSingle();
  if (!payment || payment.from_user_id !== userId) throw new AccountError("Payment not found");
  const { error } = await admin
    .from("account_entries")
    .insert({ user_id: userId, account_id: account.id, amount_usdc: 0, type: "spare", payment_id: payment.id, created_at: now() });
  if (!error) return;
  if (error.code !== "23505") throw new AccountError(error.message);
  const undone = await admin.from("account_entries").update({ amount_usdc: 0 }).eq("user_id", userId).eq("payment_id", payment.id).eq("type", "spare");
  if (undone.error) throw new AccountError(undone.error.message);
}

/**
 * Sets a little aside for each recent payment, into the account that asked for it. Only money that
 * is in no account is used, and all of it or none. Running it twice adds nothing.
 */
export async function applySpendSaving(user: { id: string; circle_wallet_id?: string | null }): Promise<void> {
  const rows = await loadRows(user.id);
  const account = rows?.accounts.find((a) => spendSaveOf(a) && a.spend_since);
  if (!rows || !account) return;
  const since = Math.max(Date.parse(account.spend_since!), Date.now() - SPARE_FOR);
  const admin = getSupabaseAdmin();
  const { data: payments } = await admin
    .from("payments")
    .select("id, amount_usdc, created_at")
    .eq("from_user_id", user.id)
    .eq("status", "completed")
    .gte("created_at", new Date(since).toISOString())
    .order("created_at", { ascending: true });
  const done = new Set(rows.entries.filter((e) => e.type === "spare").map((e) => e.payment_id));
  const waiting = (payments ?? []).filter((p) => !done.has(p.id));
  if (waiting.length === 0) return;

  let free = (await walletMicro(user)) - rows.accounts.reduce((sum, a) => sum + balanceOf(rows.entries, a.id), 0);
  for (const payment of waiting) {
    const spare = micro(spareOf(Number(payment.amount_usdc), spendSaveOf(account)!));
    if (spare <= 0 || spare > free) continue;
    const { error } = await admin.from("account_entries").insert({
      user_id: user.id,
      account_id: account.id,
      amount_usdc: usdc(spare),
      type: "spare",
      payment_id: payment.id,
      created_at: now(),
    });
    if (error && error.code !== "23505") throw new Error(error.message);
    if (!error) free -= spare;
  }
}

interface ScheduleRow {
  account_id: string;
  user_id: string;
  from_account_id: string | null;
  amount_usdc: number | string;
  every: ScheduleEvery;
  next_at: string;
  times_left: number | null;
  misses?: number;
  paused?: boolean;
  short?: boolean;
}

async function schedulesOf(userId: string): Promise<ScheduleRow[]> {
  const { data, error } = await getSupabaseAdmin().from("account_schedules").select("*").eq("user_id", userId);
  if (missingTable(error)) return [];
  if (error) throw new Error(error.message);
  return (data ?? []) as ScheduleRow[];
}

const stepOf = (s: { every: ScheduleEvery }) => SCHEDULE_EVERY.find((e) => e.id === s.every)!.seconds * 1000;

/** The first turn after now, counting on from `from`. */
function after(from: number, step: number): number {
  let next = from;
  while (next <= Date.now()) next += step;
  return next;
}

/** What each pool holds: every account, and Main. */
async function poolsOf(user: { id: string; circle_wallet_id?: string | null }, rows: { accounts: AccountRow[]; entries: EntryRow[] }) {
  const pools: Record<string, number> = {};
  let assigned = 0;
  for (const a of rows.accounts) {
    const balance = balanceOf(rows.entries, a.id);
    assigned += balance;
    pools[a.id] = usdc(balance);
  }
  pools.main = usdc(Math.max(0, (await walletMicro(user)) - assigned));
  return pools;
}

/** Changes a schedule only if nothing else has moved it on. False when something had. */
async function claim(s: ScheduleRow, change: Partial<ScheduleRow>): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("account_schedules")
    .update(change)
    .eq("account_id", s.account_id)
    .eq("next_at", s.next_at)
    .select("account_id");
  if (error) throw new Error(error.message);
  return Boolean(data?.length);
}

/**
 * Makes the scheduled moves that are due: one turn each, however long it has been. A turn whose source
 * is short is waited on until the next one is due, then counts as missed; after three in a row the
 * schedule pauses. Claiming the turn first means two requests cannot both make it.
 */
export async function applySchedules(user: { id: string; circle_wallet_id?: string | null }): Promise<number> {
  const due = (await schedulesOf(user.id)).filter((s) => !s.paused && Date.parse(s.next_at) <= Date.now());
  const admin = getSupabaseAdmin();
  let moved = 0;
  for (let s of due) {
    const step = stepOf(s);
    const rows = await loadRows(user.id);
    if (!rows) return moved;
    const account = rows.accounts.find((a) => a.id === s.account_id);
    if (!account) continue;

    // The turn waited on has run out: it is missed, and the one now due takes its place.
    if (s.short && Date.now() >= Date.parse(s.next_at) + step) {
      const misses = (s.misses ?? 0) + 1;
      let slot = Date.parse(s.next_at);
      while (slot + step <= Date.now()) slot += step;
      const paused = misses >= MISSES_BEFORE_PAUSE;
      const change = { next_at: new Date(slot).toISOString(), short: false, misses, paused };
      if (!(await claim(s, change))) continue;
      if (paused) {
        await recordActivity([{ user_id: user.id, type: "auto_paused", amount_usdc: null, note: account.name }]);
        continue;
      }
      s = { ...s, ...change };
    }

    const amount = micro(s.amount_usdc);
    const free = micro((await poolsOf(user, rows))[s.from_account_id ?? "main"] ?? 0);
    if (amount > free) {
      // Said once for each turn, however often it is looked at.
      await sendOnce([
        { key: `short:add:${s.account_id}:${s.next_at}`, userId: user.id, type: "auto_save_skipped", name: account.name, amount: usdc(amount) },
      ]);
      if (!s.short) await claim(s, { short: true });
      continue;
    }

    const next = new Date(after(Date.parse(s.next_at), step)).toISOString();
    if (!(await claim(s, { next_at: next, short: false, misses: 0 }))) continue;
    const entry = (account_id: string, value: number) => ({
      user_id: user.id,
      account_id,
      amount_usdc: usdc(value),
      type: "move" as const,
      payment_id: null,
      created_at: now(),
    });
    // One insert, so it cannot leave one account without reaching the other.
    const { error } = await admin
      .from("account_entries")
      .insert([...(s.from_account_id ? [entry(s.from_account_id, -amount)] : []), entry(account.id, amount)]);
    if (error) throw new Error(error.message);
    moved++;
    if (s.times_left !== null) {
      const table = admin.from("account_schedules");
      await (s.times_left <= 1 ? table.delete() : table.update({ times_left: s.times_left - 1 })).eq("account_id", s.account_id);
    }
  }
  return moved;
}

/** The pools, and every account schedule as the forecast reads it. */
export async function schedulePlans(user: { id: string; circle_wallet_id?: string | null }) {
  const rows = await loadRows(user.id);
  if (!rows) return { pools: { main: usdc(await walletMicro(user)) }, plans: [] as Omit<PlanView, "covered">[] };
  const nameOf = (id: string | null) => (id ? (rows.accounts.find((a) => a.id === id)?.name ?? "an account") : "Main");
  const plans = (await schedulesOf(user.id))
    .filter((s) => rows.accounts.some((a) => a.id === s.account_id))
    .map((s): Omit<PlanView, "covered"> => ({
      key: `add:${s.account_id}`,
      kind: "add",
      id: s.account_id,
      name: nameOf(s.account_id),
      from: s.from_account_id ?? "main",
      fromName: nameOf(s.from_account_id),
      to: s.account_id,
      amount: Number(s.amount_usdc),
      next: Date.parse(s.next_at),
      step: stepOf(s),
      times: s.times_left,
      paused: s.paused === true,
      waiting: s.short === true,
    }));
  return { pools: await poolsOf(user, rows), plans };
}

/** Skip this turn, pause, resume, or change the amount. Nothing moves here. */
export async function changeSchedule(userId: string, accountId: string, action: string, amountUsdc?: unknown): Promise<void> {
  const s = (await schedulesOf(userId)).find((x) => x.account_id === accountId);
  if (!s) throw new AccountError("That schedule is not there any more");
  const clear = { misses: 0, short: false };
  let change: Partial<ScheduleRow>;
  if (action === "pause") change = { paused: true, short: false };
  else if (action === "resume") change = { ...clear, paused: false, next_at: now() };
  else if (action === "skip") {
    // A turn being waited on gives way to the next one; otherwise the coming one is passed over.
    const next = Date.parse(s.next_at);
    change = { ...clear, next_at: new Date(next <= Date.now() ? after(next, stepOf(s)) : next + stepOf(s)).toISOString() };
  } else if (action === "amount") {
    const amount = micro(Number(amountUsdc));
    if (!Number.isFinite(amount) || amount <= 0) throw new AccountError("Enter an amount above zero");
    change = { ...clear, amount_usdc: usdc(amount) };
  } else if (action === "stop") {
    await setSchedule(userId, accountId, null);
    return;
  } else throw new AccountError("Unknown change");
  const { error } = await getSupabaseAdmin().from("account_schedules").update(change).eq("account_id", accountId).eq("user_id", userId);
  if (error) throw new AccountError(error.message);
}

/** The daily run: makes due moves for people who have not opened the app. */
export async function applyAllSchedules(): Promise<{ moved: number; failed: number }> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("account_schedules").select("user_id").lte("next_at", now());
  if (missingTable(error)) return { moved: 0, failed: 0 };
  if (error) throw new Error(error.message);
  const ids = [...new Set((data ?? []).map((s) => s.user_id as string))];
  const { data: users } = ids.length ? await admin.from("users").select("id, circle_wallet_id").in("id", ids) : { data: [] };
  let moved = 0;
  let failed = 0;
  for (const user of users ?? []) {
    try {
      moved += await applySchedules(user);
    } catch (e) {
      failed++;
      console.error("[auto-add-failed]", user.id, e);
    }
  }
  return { moved, failed };
}

/** Checks a schedule asked for, and returns the row to keep. */
function cleanSchedule(accounts: AccountRow[], selfId: string, input: unknown) {
  const s = input as Partial<Schedule>;
  const amount = micro(Number(s?.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new AccountError("Enter an amount above zero");
  const every = scheduleChoices().find((e) => e.id === s.every);
  if (!every) throw new AccountError("Choose how often");
  const fromId = s.fromId || null;
  if (fromId) find(accounts, fromId);
  if (fromId === selfId) throw new AccountError("Choose a different account to take it from");
  const times = s.times ?? null;
  if (times !== null && !(Number.isInteger(times) && times >= 1 && times <= 1000)) {
    throw new AccountError("Choose between 1 and 1000 times");
  }
  return { from_account_id: fromId, amount_usdc: usdc(amount), every: every.id, times_left: times };
}

/** Sets or removes an account's schedule. A new one is due at once. */
async function setSchedule(userId: string, accountId: string, row: ReturnType<typeof cleanSchedule> | null) {
  const admin = getSupabaseAdmin();
  const { error: cleared } = await admin.from("account_schedules").delete().eq("account_id", accountId).eq("user_id", userId);
  if (cleared && !missingTable(cleared)) throw new AccountError(cleared.message);
  if (!row) return;
  if (cleared) throw new AccountError("Auto-add on a schedule is not switched on yet");
  const { error } = await admin.from("account_schedules").insert({ account_id: accountId, user_id: userId, next_at: now(), ...row });
  if (error) throw new AccountError(error.message);
}

/** Automatic rules start afresh, so changing what counts never reaches back to money already here. */
export async function restartAutoFunding(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("accounts")
    .update({ auto_since: now() })
    .eq("user_id", userId)
    .neq("auto_type", "none");
  if (error && !missingTable(error)) throw new Error(error.message);
}

async function walletMicro(user: { id: string; circle_wallet_id?: string | null }): Promise<number> {
  if (!user.circle_wallet_id) return 0;
  const { userToken } = await getCircleUserToken(user.id);
  return micro(await getUSDCBalance(user.circle_wallet_id, userToken));
}

/**
 * Gives someone with no accounts the usual ones, so they have somewhere to start, and makes sure
 * everyone has a Savings account.
 */
export async function ensureStarterAccounts(userId: string): Promise<void> {
  const rows = await loadRows(userId);
  if (!rows || rows.accounts.some(isSavingsAccount)) return;
  const missing = rows.accounts.length === 0 ? STARTER_ACCOUNTS : [SAVINGS_ACCOUNT];
  const start = Date.now();
  const { error } = await getSupabaseAdmin()
    .from("accounts")
    .insert(
      missing.map((name, i) => ({
        user_id: userId,
        name,
        auto_type: "none",
        auto_value: 0,
        auto_since: null,
        created_at: new Date(start + i).toISOString(), // keeps them in this order
      }))
    );
  // 23505: another request created them first.
  if (error && error.code !== "23505") throw new Error(error.message);
}

function recentEntries(entries: EntryRow[], balance: number) {
  let running = balance;
  // An entry of nothing only marks a payment that was left out.
  return entries.filter((e) => micro(e.amount_usdc) !== 0).slice(0, 8).map((e) => {
    const entry = { id: e.id, amount: Number(e.amount_usdc), type: e.type, at: e.created_at, after: usdc(running) };
    running -= micro(e.amount_usdc);
    return entry;
  });
}

const scheduleOf = (s: ScheduleRow | undefined): Schedule | null =>
  s ? { amount: Number(s.amount_usdc), every: s.every, fromId: s.from_account_id, times: s.times_left, paused: s.paused === true } : null;

export async function summarizeAccounts(user: { id: string; circle_wallet_id?: string | null }): Promise<AccountsSummary> {
  await applyAutoFunding(user.id);
  // A schedule that cannot run must not stop the accounts being shown.
  await applySchedules(user).catch((e) => console.error("[auto-add-failed]", user.id, e));
  await applySpendSaving(user).catch((e) => console.error("[spare-saving-failed]", user.id, e));
  const [rows, wallet, schedules] = await Promise.all([loadRows(user.id), walletMicro(user), schedulesOf(user.id).catch(() => [])]);
  if (!rows) return { available: false, accounts: [], wallet: usdc(wallet), unassigned: usdc(wallet) };

  const start = new Date();
  const monthStart = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1);
  let assigned = 0;
  // Savings leads, the rest stay in the order they were made.
  const ordered = [...rows.accounts].sort((a, b) => Number(isSavingsAccount(b)) - Number(isSavingsAccount(a)));
  const accounts = ordered.map((a) => {
    const mine = rows.entries.filter((e) => e.account_id === a.id);
    const month = mine.filter((e) => Date.parse(e.created_at) >= monthStart);
    const balance = balanceOf(mine, a.id);
    assigned += balance;
    return {
      id: a.id,
      name: a.name,
      balance: usdc(balance),
      autoType: a.auto_type,
      autoValue: Number(a.auto_value),
      spentThisMonth: usdc(-month.filter((e) => e.type === "spend").reduce((s, e) => s + micro(e.amount_usdc), 0)),
      addedThisMonth: usdc(
        month.filter((e) => e.type === "add" || e.type === "auto" || e.type === "spare").reduce((s, e) => s + micro(e.amount_usdc), 0)
      ),
      // Newest first, so each line's balance is today's with every later entry undone.
      recent: recentEntries(mine, balance),
      schedule: scheduleOf(schedules.find((s) => s.account_id === a.id)),
      spendSave: spendSaveOf(a),
    };
  });

  return { available: true, accounts, wallet: usdc(wallet), unassigned: usdc(wallet - assigned) };
}

function cleanName(value: unknown): string {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > 30) throw new AccountError("Give the account a name of up to 30 characters");
  return name;
}

function cleanRule(type: unknown, value: unknown): { auto_type: AutoType; auto_value: number } {
  if (type === undefined || type === "none") return { auto_type: "none", auto_value: 0 };
  if (type !== "percent" && type !== "fixed") throw new AccountError("Choose how the account gets money");
  const amount = Number(value);
  if (!Number.isFinite(amount) || micro(amount) <= 0) throw new AccountError("Enter a number above zero");
  if (type === "percent" && amount > 100) throw new AccountError("A percentage cannot be more than 100");
  return { auto_type: type, auto_value: usdc(micro(amount)) };
}

/** One account at a time collects what is set aside, so turning it on here turns it off elsewhere. */
async function setSpendSave(userId: string, account: AccountRow, input: unknown) {
  const { rule, value } = (input ?? {}) as { rule?: unknown; value?: unknown };
  const amount = Number(value);
  const fine =
    rule === "none" ||
    (rule === "round" && ROUND_TO.includes(amount)) ||
    (rule === "percent" && Number.isInteger(amount) && amount >= 1 && amount <= 50);
  if (!fine) throw new AccountError("Choose how much to set aside");
  const admin = getSupabaseAdmin();
  const failed = (error: { message: string; code?: string } | null) => {
    if (!error) return;
    throw new AccountError(error.code === "PGRST204" || error.code === "42703" ? "Saving as you pay is not switched on yet" : error.message);
  };
  if (rule === "none") {
    failed((await admin.from("accounts").update({ spend_rule: "none", spend_value: 0, spend_since: null }).eq("id", account.id).eq("user_id", userId)).error);
    return;
  }
  const unchanged = account.spend_rule === rule && Number(account.spend_value) === amount;
  if (unchanged) return;
  failed((await admin.from("accounts").update({ spend_rule: "none", spend_value: 0, spend_since: null }).eq("user_id", userId)).error);
  failed((await admin.from("accounts").update({ spend_rule: rule, spend_value: amount, spend_since: now() }).eq("id", account.id).eq("user_id", userId)).error);
}

function assertFits(accounts: AccountRow[], name: string, rule: { auto_type: AutoType; auto_value: number }, selfId?: string) {
  const others = accounts.filter((a) => a.id !== selfId);
  if (others.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
    throw new AccountError(`You already have an account called ${name}`);
  }
  const percent = others.reduce((s, a) => (a.auto_type === "percent" ? s + Number(a.auto_value) : s), 0);
  if (rule.auto_type === "percent" && percent + rule.auto_value > 100) {
    throw new AccountError(`Your accounts already take ${percent}% of money in, so this one can take up to ${100 - percent}%`);
  }
}

export async function createAccount(userId: string, input: { name?: unknown; autoType?: unknown; autoValue?: unknown; schedule?: unknown }) {
  await applyAutoFunding(userId);
  const { accounts } = await requireRows(userId);
  if (accounts.length >= MAX_ACCOUNTS) throw new AccountError(`You can have up to ${MAX_ACCOUNTS} accounts`);
  const name = cleanName(input.name);
  const rule = cleanRule(input.autoType, input.autoValue);
  assertFits(accounts, name, rule);
  // Checked before the account is made, so a refusal leaves nothing behind.
  const schedule = input.schedule ? cleanSchedule(accounts, "", input.schedule) : null;
  const { data, error } = await getSupabaseAdmin()
    .from("accounts")
    .insert({ user_id: userId, name, ...rule, auto_since: rule.auto_type === "none" ? null : now(), created_at: now() })
    .select()
    .single();
  if (error) throw new AccountError(error.code === "23505" ? `You already have an account called ${name}` : error.message);
  if (schedule) await setSchedule(userId, (data as AccountRow).id, schedule);
  return data as AccountRow;
}

function find(accounts: AccountRow[], id: unknown): AccountRow {
  const account = accounts.find((a) => a.id === id);
  if (!account) throw new AccountError("Account not found");
  return account;
}

export async function updateAccount(userId: string, id: string, input: { name?: unknown; autoType?: unknown; autoValue?: unknown; schedule?: unknown; spendSave?: unknown }) {
  // Money that already arrived is split under the old rule before the new one takes over.
  await applyAutoFunding(userId);
  const { accounts } = await requireRows(userId);
  const account = find(accounts, id);
  const name = input.name === undefined ? account.name : cleanName(input.name);
  const rule =
    input.autoType === undefined
      ? { auto_type: account.auto_type, auto_value: Number(account.auto_value) }
      : cleanRule(input.autoType, input.autoValue);
  if (name !== account.name && isSavingsAccount(account)) throw new AccountError("The Savings account keeps its name");
  assertFits(accounts, name, rule, id);
  const schedule = input.schedule ? cleanSchedule(accounts, id, input.schedule) : null;
  const changed = rule.auto_type !== account.auto_type || rule.auto_value !== Number(account.auto_value);
  const { error } = await getSupabaseAdmin()
    .from("accounts")
    .update({ name, ...rule, auto_since: !changed ? account.auto_since : rule.auto_type === "none" ? null : now() })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw new AccountError(error.message);
  if (input.schedule !== undefined) await setSchedule(userId, id, schedule);
  if (input.spendSave !== undefined) await setSpendSave(userId, account, input.spendSave);
}

/** The account's money stays in the wallet and becomes unassigned. */
export async function deleteAccount(userId: string, id: string) {
  const { accounts } = await requireRows(userId);
  if (isSavingsAccount(find(accounts, id))) throw new AccountError("The Savings account cannot be deleted");
  const admin = getSupabaseAdmin();
  await admin.from("account_entries").delete().eq("account_id", id).eq("user_id", userId);
  const { error } = await admin.from("accounts").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new AccountError(error.message);
}

/** Moves money between an account and the unassigned part of the wallet, or between two accounts. */
export async function moveMoney(
  user: { id: string; circle_wallet_id?: string | null },
  input: { fromId?: string | null; toId?: string | null; amountUsdc?: unknown }
) {
  await applyAutoFunding(user.id);
  const { accounts, entries } = await requireRows(user.id);
  const { fromId = null, toId = null } = input;
  if (!fromId && !toId) throw new AccountError("Choose an account");
  if (fromId === toId) throw new AccountError("Choose two different places");
  if (fromId) find(accounts, fromId);
  if (toId) find(accounts, toId);

  const amount = micro(Number(input.amountUsdc));
  if (!Number.isFinite(amount) || amount <= 0) throw new AccountError("Enter an amount above zero");
  if (fromId) {
    if (amount > balanceOf(entries, fromId)) throw new AccountError("That is more than this account holds");
  } else {
    const assigned = accounts.reduce((sum, a) => sum + balanceOf(entries, a.id), 0);
    if (amount > (await walletMicro(user)) - assigned) {
      throw new AccountError("That is more than you have free in your wallet");
    }
  }

  const type: EntryType = fromId && toId ? "move" : toId ? "add" : "take";
  const entry = (account_id: string, value: number) => ({
    user_id: user.id,
    account_id,
    amount_usdc: usdc(value),
    type,
    payment_id: null,
    created_at: now(),
  });
  // One insert, so a move cannot take from one account without reaching the other.
  const { error } = await getSupabaseAdmin()
    .from("account_entries")
    .insert([...(fromId ? [entry(fromId, -amount)] : []), ...(toId ? [entry(toId, amount)] : [])]);
  if (error) throw new AccountError(error.message);
}

/**
 * Puts a whole incoming payment into one account: the recipient asked for it there, or their code
 * named it. Best effort, because the money has already moved; if the account is not theirs or
 * anything fails, the payment simply stays in the wallet and follows the usual rules.
 */
export async function fillFromPayment(recipientId: string, accountId: unknown, paymentId: string, amountUsdc: number | string) {
  if (typeof accountId !== "string" || !accountId) return;
  try {
    const rows = await loadRows(recipientId);
    if (!rows?.accounts.some((a) => a.id === accountId)) return;
    if (rows.entries.some((e) => e.type === "auto" && e.payment_id === paymentId)) return;
    const { error } = await getSupabaseAdmin().from("account_entries").insert({
      user_id: recipientId,
      account_id: accountId,
      amount_usdc: usdc(micro(amountUsdc)),
      type: "auto",
      payment_id: paymentId,
      created_at: now(),
    });
    if (error && error.code !== "23505") console.error("Could not fill the account:", error.message);
  } catch (e) {
    console.error("Could not fill the account:", e);
  }
}

/** True when the account exists and is this user's. */
export async function ownsAccount(userId: string, accountId: unknown): Promise<boolean> {
  const rows = await loadRows(userId);
  return Boolean(rows?.accounts.some((a) => a.id === accountId));
}

/**
 * Notes that a payment the user already made came out of an account. The money has moved, so this
 * takes what the account holds at most; anything above that came from the rest of the wallet.
 */
export async function spendFrom(userId: string, accountId: unknown, paymentId: unknown) {
  await applyAutoFunding(userId);
  const { accounts, entries } = await requireRows(userId);
  const account = find(accounts, accountId);
  const admin = getSupabaseAdmin();
  const { data: payment } = await admin
    .from("payments")
    .select("id, from_user_id, amount_usdc, status")
    .eq("id", String(paymentId))
    .maybeSingle();
  if (!payment || payment.from_user_id !== userId || payment.status !== "completed") {
    throw new AccountError("Payment not found");
  }
  const counted = () => new AccountError("This payment is already counted against an account");
  if (entries.some((e) => e.type === "spend" && e.payment_id === payment.id)) throw counted();

  const amount = Math.min(micro(payment.amount_usdc), balanceOf(entries, account.id));
  if (amount <= 0) return;
  const { error } = await admin.from("account_entries").insert({
    user_id: userId,
    account_id: account.id,
    amount_usdc: usdc(-amount),
    type: "spend",
    payment_id: payment.id,
    created_at: now(),
  });
  if (error) throw error.code === "23505" ? counted() : new AccountError(error.message);
}

/**
 * Refuses, before any PIN, to lock or save more than the chosen source holds. No account means Main,
 * the part of the wallet that is in no account.
 */
export async function assertCanFund(
  user: { id: string; circle_wallet_id?: string | null },
  accountId: unknown,
  units: bigint
) {
  await applyAutoFunding(user.id);
  const rows = await loadRows(user.id);
  if (!rows) return;
  const amount = Number(units);
  if (accountId) {
    const account = find(rows.accounts, accountId);
    if (amount > balanceOf(rows.entries, account.id)) {
      throw new AccountError(`${account.name} does not hold that much. Add money to it, or pick another account.`);
    }
    return;
  }
  const assigned = rows.accounts.reduce((sum, a) => sum + balanceOf(rows.entries, a.id), 0);
  if (amount > (await walletMicro(user)) - assigned) {
    throw new AccountError("Main does not hold that much. Pick another account.");
  }
}

/**
 * Keeps an account in step with money that has moved into a lock or goal (negative) or come back
 * from one (positive). The chain has already moved it, so this never takes more than is there.
 */
export async function recordSavingsTransfer(userId: string, accountId: string, amountUsdc: number) {
  await applyAutoFunding(userId);
  const { accounts, entries } = await requireRows(userId);
  const account = find(accounts, accountId);
  const wanted = micro(amountUsdc);
  const amount = wanted < 0 ? -Math.min(-wanted, balanceOf(entries, account.id)) : wanted;
  if (amount === 0) return;
  const { error } = await getSupabaseAdmin().from("account_entries").insert({
    user_id: userId,
    account_id: account.id,
    amount_usdc: usdc(amount),
    type: "move",
    payment_id: null,
    created_at: now(),
  });
  if (error) throw new AccountError(error.message);
}
