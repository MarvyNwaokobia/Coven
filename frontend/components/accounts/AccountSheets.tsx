"use client";

import { SAVINGS_ON } from "@/lib/network";
import { useDisplayMoney } from "@/lib/useDisplayMoney";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import Private, { EyeToggle } from "@/components/Private";
import { FormEvent, useState } from "react";
import Link from "next/link";
import Coverage from "@/components/Coverage";
import Sheet, { Chip } from "@/components/Sheet";
import AccountPicker from "@/components/accounts/AccountPicker";
import AccountOptions from "@/components/accounts/AccountOptions";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { ACCOUNT_SUGGESTIONS, ENTRY_LABELS, ROUND_TO, SPEND_PERCENTS, spareOf, type SpendSave, isSavingsAccount, ruleLabel, scheduleChoices, SCHEDULE_EVERY, type Account, type AccountsSummary, type AutoType, type Schedule, type ScheduleEvery } from "@/lib/accounts";

const amountOnly = (v: string) => v.replace(/[^0-9.]/g, "");

/** Runs a change, keeps the pop-up open with the reason if it is refused. */
function useChange(onDone: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(path: string, init: { method?: string; json?: object }) {
    setBusy(true);
    setError("");
    try {
      await api(path, init);
      await onDone();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, change };
}

/** How an account is filled: by hand, from money coming in, or on a schedule. */
interface Filling {
  mode: "none" | "income" | "schedule";
  /** For money coming in. */
  type: "percent" | "fixed";
  value: string;
  amount: string;
  every: ScheduleEvery;
  fromId: string;
  /** Empty runs until stopped. */
  times: string;
}

function fillingOf(account?: Account): Filling {
  const s = account?.schedule;
  const income = account && account.autoType !== "none";
  return {
    mode: s ? "schedule" : income ? "income" : "none",
    type: account?.autoType === "fixed" ? "fixed" : "percent",
    value: income ? String(account.autoValue) : "",
    amount: s ? String(s.amount) : "",
    every: s?.every ?? "week",
    fromId: s?.fromId ?? "",
    times: s?.times ? String(s.times) : "",
  };
}

/** What to send the server for a choice. */
function fillingBody(f: Filling): { autoType: AutoType; autoValue: string; schedule: Schedule | null } {
  return {
    autoType: f.mode === "income" ? f.type : "none",
    autoValue: f.value,
    schedule:
      f.mode === "schedule"
        ? { amount: Number(f.amount), every: f.every, fromId: f.fromId || null, times: f.times ? Number(f.times) : null }
        : null,
  };
}

/** Ready-made counts for a schedule. */
const TIMES = ["3", "5", "6", "12"];

function RuleFields({
  filling,
  onChange,
  sources,
  accountId,
}: {
  /** The account being filled; "" while it is being made. */
  accountId: string;
  filling: Filling;
  onChange: (next: Filling) => void;
  /** Where a scheduled move can come from, Main first. */
  sources: { id: string; name: string; balance: number }[];
}) {
  const set = (part: Partial<Filling>) => onChange({ ...filling, ...part });
  const { mode, type } = filling;
  // A count that is not one of the ready-made ones is shown in its own box.
  const [own, setOwn] = useState(() => filling.times !== "" && !TIMES.includes(filling.times));
  const pickTimes = (times: string) => {
    setOwn(false);
    set({ times });
  };
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-xs font-semibold text-ink-soft">How should it get money?</legend>
      <div className="flex flex-wrap gap-2">
        <Chip on={mode === "none"} onClick={() => set({ mode: "none" })}>Manually</Chip>
        <Chip on={mode === "schedule"} onClick={() => set({ mode: "schedule" })}>On a schedule</Chip>
        <Chip on={mode === "income"} onClick={() => set({ mode: "income" })}>When money comes in</Chip>
      </div>
      {mode === "income" && (
        <div className="space-y-2 rounded-lg bg-surface-2 p-3">
          <p className="text-xs text-ink-soft">Each time you receive money, move into this account:</p>
          <div className="flex flex-wrap gap-2">
            <Chip on={type === "percent"} onClick={() => set({ type: "percent" })}>A percentage</Chip>
            <Chip on={type === "fixed"} onClick={() => set({ type: "fixed" })}>A set amount</Chip>
          </div>
          <Input
            aria-label={type === "percent" ? "Percentage" : "Amount"}
            prefix={type === "percent" ? "%" : "$"}
            inputMode="decimal"
            placeholder={type === "percent" ? "10" : "20.00"}
            value={filling.value}
            onChange={(e) => set({ value: amountOnly(e.target.value) })}
            required
          />
          <p className="text-xs text-ink-mute">You can still add money by hand at any time.</p>
        </div>
      )}
      {mode === "schedule" && (
        <div className="space-y-3 rounded-lg bg-surface-2 p-3">
          <Input label="How much each time?" prefix="$" inputMode="decimal" placeholder="5.00" value={filling.amount} onChange={(e) => set({ amount: amountOnly(e.target.value) })} required />
          <div className="flex flex-wrap gap-2">
            {scheduleChoices().map((c) => (
              <Chip key={c.id} on={filling.every === c.id} onClick={() => set({ every: c.id })}>{c.label}</Chip>
            ))}
          </div>
          <AccountPicker label="Take it from" value={filling.fromId} onChange={(fromId) => set({ fromId })} options={sources} />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-soft">How many times?</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={!own && filling.times === ""} onClick={() => pickTimes("")}>Until I stop it</Chip>
              {TIMES.map((t) => (
                <Chip key={t} on={!own && filling.times === t} onClick={() => pickTimes(t)}>{t} times</Chip>
              ))}
              <Chip on={own} onClick={() => { setOwn(true); set({ times: "" }); }}>Other</Chip>
            </div>
            {own && (
              <Input
                aria-label="Number of times"
                inputMode="numeric"
                placeholder="8"
                value={filling.times}
                onChange={(e) => set({ times: e.target.value.replace(/[^0-9]/g, "") })}
                autoFocus
                required
              />
            )}
          </div>
          <Coverage
            draft={{
              key: `add:${accountId}`,
              from: filling.fromId || "main",
              to: accountId || null,
              amount: Number(filling.amount),
              step: SCHEDULE_EVERY.find((e) => e.id === filling.every)!.seconds * 1000,
              times: filling.times ? Number(filling.times) : null,
            }}
          />
          <p className="text-xs text-ink-mute">The first one moves as soon as you save. If there is not enough, it waits and tells you.</p>
        </div>
      )}
      {mode === "none" && <p className="text-xs text-ink-mute">You add money yourself, whenever you like.</p>}
    </fieldset>
  );
}

export function NewAccountSheet({
  summary,
  taken,
  onClose,
  onDone,
}: {
  summary: AccountsSummary;
  taken: string[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [custom, setCustom] = useState(false);
  const [filling, setFilling] = useState<Filling>(() => fillingOf());
  const { busy, error, change } = useChange(onDone);
  const used = new Set(taken.map((n) => n.toLowerCase()));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (await change("/api/accounts", { json: { name, ...fillingBody(filling) } })) onClose();
  }

  return (
    <Sheet label="New account" busy={busy} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5 p-5">
        <div>
          <h2 className="text-lg font-extrabold text-ink">New account</h2>
          <p className="mt-1 text-sm text-ink-soft">A named part of your wallet, so you know what each bit of money is for.</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-ink-soft">What is it for?</legend>
          <div className="flex flex-wrap gap-2">
            {ACCOUNT_SUGGESTIONS.filter((n) => !used.has(n.toLowerCase())).map((n) => (
              <Chip
                key={n}
                on={!custom && name === n}
                onClick={() => {
                  setCustom(false);
                  setName(n);
                }}
              >
                {n}
              </Chip>
            ))}
            <Chip
              on={custom}
              onClick={() => {
                setCustom(true);
                setName("");
              }}
            >
              Other
            </Chip>
          </div>
          {custom && (
            <Input aria-label="Account name" placeholder="Name it, e.g. Church" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus required />
          )}
        </fieldset>
        <RuleFields
          accountId=""
          filling={filling}
          onChange={setFilling}
          sources={[{ id: "", name: "Main", balance: Math.max(0, summary.unassigned) }, ...summary.accounts]}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" fullWidth loading={busy} disabled={!name.trim()}>Create account</Button>
        </div>
      </form>
    </Sheet>
  );
}

type View = "home" | "add" | "take" | "rule" | "rename" | "delete" | "spare";

const SPARE_CHOICES: (SpendSave | null)[] = [
  null,
  ...ROUND_TO.map((value) => ({ rule: "round" as const, value })),
  ...SPEND_PERCENTS.map((value) => ({ rule: "percent" as const, value })),
];
const spareName = (s: SpendSave | null) => (!s ? "Off" : s.rule === "round" ? `Round up to $${s.value}` : `${s.value}% of it`);

export function AccountSheet({
  account,
  summary,
  initialView = "home",
  onClose,
  onDone,
}: {
  account: Account;
  summary: AccountsSummary;
  initialView?: View;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [hidden] = useBalanceHidden(account.id);
  const [mainHidden] = useBalanceHidden("main");
  const [view, setView] = useState<View>(initialView);
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const [name, setName] = useState(account.name);
  const [filling, setFilling] = useState<Filling>(() => fillingOf(account));
  const [spare, setSpare] = useState<SpendSave | null>(account.spendSave ?? null);
  const { busy, error, change } = useChange(onDone);

  const others = summary.accounts.filter((a) => a.id !== account.id);
  const limit = view === "add" ? Math.max(0, summary.unassigned) : account.balance;
  const tooMuch = Number(amount) > limit;
  const path = `/api/accounts/${account.id}`;

  function go(next: View) {
    setName(account.name);
    setAmount("");
    setTo("");
    setFilling(fillingOf(account));
    setSpare(account.spendSave ?? null);
    setView(next);
  }

  const money = useDisplayMoney();
  async function submit(e: FormEvent) {
    e.preventDefault();
    let ok = false;
    if (view === "add") ok = await change("/api/accounts/money", { json: { toId: account.id, amountUsdc: amount } });
    else if (view === "take") {
      ok = await change("/api/accounts/money", { json: { fromId: account.id, toId: to || null, amountUsdc: amount } });
    } else if (view === "rename") ok = await change(path, { method: "PATCH", json: { name } });
    else if (view === "rule") ok = await change(path, { method: "PATCH", json: fillingBody(filling) });
    else if (view === "spare") ok = await change(path, { method: "PATCH", json: { spendSave: spare ?? { rule: "none" } } });
    else if (view === "delete" && (await change(path, { method: "DELETE" }))) return onClose();
    if (ok) go("home");
  }

  return (
    <Sheet label={account.name} busy={busy} onClose={onClose}>
      <PrivacyScope.Provider value={account.id}>
      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="relative pr-10">
          <EyeToggle className="absolute -right-2 -top-2 text-ink" />
          <h2 className="text-sm font-bold text-ink-soft">{account.name}</h2>
          <p className="amount text-3xl font-extrabold text-ink"><Private>{money.format(account.balance)}</Private></p>
          <p className="mt-1 text-xs text-ink-mute">
            {ruleLabel(account, hidden)} · spent <Private>{money.format(account.spentThisMonth)}</Private> this month
          </p>
        </div>

        {view === "home" && (
          <>
            {account.schedule && (
              <Link href="/plans" className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2 text-xs text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="font-bold text-ink">{account.schedule.paused ? "Auto-add is paused" : "How far your balance goes"}</span>
                <span className="font-bold text-accent">Manage</span>
              </Link>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" onClick={() => go("add")}>Add money</Button>
              <Button type="button" variant="secondary" disabled={account.balance <= 0} onClick={() => go("take")}>Move out</Button>
              <Link
                href={`/send?account=${account.id}`}
                className="col-span-2 inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface text-sm font-semibold text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Pay someone from this account
              </Link>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-mute">Recent</h3>
              {account.recent.length === 0 ? (
                <p className="text-sm text-ink-soft">Nothing yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {account.recent.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="text-ink-soft">
                        {ENTRY_LABELS[e.type]}
                        <span className="text-ink-mute"> · {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                      </span>
                      <span className="text-right">
                        <span className={`amount block font-bold ${e.amount > 0 ? "text-pos" : "text-ink"}`}>
                          {e.amount > 0 ? "+" : "−"}
                          <Private>{money.format(Math.abs(e.amount))}</Private>
                        </span>
                        <span className="block text-[0.6875rem] text-ink-mute">
                          Left <span className="amount"><Private>{money.format(e.after)}</Private></span>
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isSavingsAccount(account) && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => go("spare")} className="col-span-2 flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-accent-line bg-accent-soft px-3 text-center text-sm font-bold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  {account.spendSave ? `Saving as you pay: ${spareName(account.spendSave).toLowerCase()}` : "Save when I pay"}
                </button>
                <button type="button" onClick={() => go("rule")} className="col-span-2 flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-accent-line bg-accent-soft px-3 text-center text-sm font-bold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  Auto-add to Savings
                </button>
                {[
                  { href: "/savings", label: "Lock or set a goal" },
                  ...(SAVINGS_ON ? [{ href: "/savings?new=auto", label: "Auto-save to a goal" }] : []),
                ].map((o) => (
                  <Link key={o.href} href={o.href} className="flex min-h-11 items-center justify-center rounded-full border border-accent-line bg-accent-soft px-3 text-center text-sm font-bold text-accent only:col-span-2">
                    {o.label}
                  </Link>
                ))}
              </div>
            )}

            {!isSavingsAccount(account) && <AccountOptions account={account} onPick={go} />}
          </>
        )}

        {(view === "add" || view === "take") && (
          <>
            {view === "take" && (
              <AccountPicker
                label="Move it to"
                value={to}
                onChange={setTo}
                options={[
                  { id: "", name: "Main", balance: Math.max(0, summary.unassigned) },
                  ...others.map((a) => ({ id: a.id, name: a.name, balance: a.balance })),
                ]}
              />
            )}
            <div className="space-y-2">
              <Input
                label="How much?"
                prefix="$"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(amountOnly(e.target.value))}
                required
                autoFocus
                error={tooMuch ? "That is more than is available" : undefined}
                hint={(view === "add" ? mainHidden : hidden) ? "Balance hidden" : `${view === "add" ? "In Main" : "In this account"}: ${formatUSDC(limit)}`}
              />
              <div className="flex flex-wrap gap-2">
                {[1, 5, 10, 50].filter((q) => q <= limit).map((q) => (
                  <Chip key={q} on={amount === String(q)} onClick={() => setAmount(String(q))}>${q}</Chip>
                ))}
                {limit > 0 && <Chip on={amount === String(limit)} onClick={() => setAmount(String(limit))}>All</Chip>}
              </div>
            </div>
          </>
        )}

        {view === "rename" && (
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus required />
        )}

        {view === "rule" && (
          <RuleFields
            accountId={account.id}
            filling={filling}
            onChange={setFilling}
            sources={[{ id: "", name: "Main", balance: Math.max(0, summary.unassigned) }, ...others]}
          />
        )}

        {view === "spare" && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-semibold text-ink-soft">Each time you pay someone, set aside</legend>
            <div className="flex flex-wrap gap-2">
              {SPARE_CHOICES.map((c) => (
                <Chip key={spareName(c)} on={spareName(c) === spareName(spare)} onClick={() => setSpare(c)}>
                  {spareName(c)}
                </Chip>
              ))}
            </div>
            <p className="text-sm text-ink-soft">
              {spare
                ? `Pay $4.30 and ${formatUSDC(spareOf(4.3, spare))} goes into ${account.name}.`
                : "Nothing extra is set aside."}
            </p>
            <p className="text-xs text-ink-mute">It comes from Main and stays in your wallet. If Main is short, it keeps trying for a day, then skips it. One account at a time collects it.</p>
          </fieldset>
        )}

        {view === "delete" && (
          <p className="rounded-lg bg-surface-2 px-3.5 py-3 text-sm text-ink-soft">
            The account and its history are removed. The <Private>{money.format(account.balance)}</Private> in it goes back to Main.
          </p>
        )}

        {error && <Alert>{error}</Alert>}

        {view === "home" ? (
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>Close</Button>
        ) : (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => go("home")}>Back</Button>
            <Button type="submit" fullWidth loading={busy} disabled={((tooMuch || !Number(amount)) && (view === "add" || view === "take")) || (view === "rename" && !name.trim())} variant={view === "delete" ? "danger" : "primary"}>
              {(view === "add" || view === "take") && !Number(amount) ? "Enter an amount" : view === "add" ? "Add money" : view === "take" ? "Move" : view === "rule" || view === "rename" || view === "spare" ? "Save" : "Delete"}
            </Button>
          </div>
        )}
      </form>
      </PrivacyScope.Provider>
    </Sheet>
  );
}
