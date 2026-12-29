"use client";

import Coverage from "@/components/Coverage";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { FormEvent, useState } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { isSavingsAccount, type AccountsSummary } from "@/lib/accounts";
import Sheet, { Chip } from "@/components/Sheet";
import AccountPicker from "@/components/accounts/AccountPicker";
import { formatUSDC } from "@/lib/format";
import { autoSaveChoices, BREAK_PENALTY_PERCENT, LOCK_DURATIONS, LOCK_UNITS, MAX_LOCK_DAYS, timesAllowed, type SavingsAction } from "@/lib/savings";
import type { Panel } from "./types";

const QUICK_AMOUNTS = [1, 5, 10, 50];
const LOCK_NAMES = ["Rent", "School fees", "Emergency"];
const GOAL_NAMES = ["New phone", "Travel", "Laptop"];
const GOAL_DATES = [
  { label: "1 month", months: 1 },
  { label: "3 months", months: 3 },
  { label: "6 months", months: 6 },
  { label: "1 year", months: 12 },
];

const amountOnly = (v: string) => v.replace(/[^0-9.]/g, "");
const day = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function monthsFromNow(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export default function ActionSheet({
  panel,
  wallet,
  accounts,
  busy,
  progress,
  error,
  onClose,
  onSubmit,
}: {
  panel: Panel;
  /** USDC available in the wallet; null while unknown. */
  wallet: number | null;
  /** Null when accounts are unavailable, and the wallet is then the only source. */
  accounts: AccountsSummary | null;
  busy: boolean;
  /** What is happening right now, while busy. */
  progress: string;
  error: string;
  onClose: () => void;
  onSubmit: (action: SavingsAction) => void;
}) {
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [date, setDate] = useState(() => monthsFromNow(3));
  const [duration, setDuration] = useState<(typeof LOCK_DURATIONS)[number]["id"] | "custom">("1mo");
  const [length, setLength] = useState("");
  const [unit, setUnit] = useState<(typeof LOCK_UNITS)[number]["id"]>("days");

  const [every, setEvery] = useState<ReturnType<typeof autoSaveChoices>[number]["id"]>("1w");
  const [count, setCount] = useState<number>();
  // Typing a number of one's own takes over from the choices.
  const [own, setOwn] = useState<string | null>(null);

  // Undefined until the person picks, so Savings is the default even if accounts load late.
  const [picked, setPicked] = useState<string>();

  const position = "position" in panel ? panel.position : null;
  const adding = panel.type === "deposit" || panel.type === "new-lock" || panel.type === "new-target";
  // The most this form can move: the wallet when adding, what is saved here when taking out.
  const savings = accounts?.accounts.find(isSavingsAccount);
  // Money coming back always suits Savings. Money going in starts there only if it holds some.
  const returns = panel.type === "withdraw" || panel.type === "break";
  const source = picked ?? (savings && (returns || savings.balance > 0) ? savings.id : "");
  const account = accounts?.accounts.find((a) => a.id === source);
  const [hidden] = useBalanceHidden(panel.type === "withdraw" ? "plans" : source || "main");
  const sourceName = !accounts ? "your wallet" : (account?.name ?? "Main");
  const inSource = !accounts ? wallet : account ? account.balance : Math.max(0, accounts.unassigned);
  const limit = panel.type === "withdraw" ? position!.balance : adding ? inSource : null;
  
  const tooMuch = limit !== null && Number(amount) > limit;

  const days = (Number(length) || 0) * LOCK_UNITS.find((u) => u.id === unit)!.days;
  const badLength = panel.type === "new-lock" && duration === "custom" && (days < 1 || days > MAX_LOCK_DAYS);
  const lockSeconds = duration === "custom" ? days * 86400 : LOCK_DURATIONS.find((d) => d.id === duration)!.seconds;
  const unlocks = new Date(Date.now() + lockSeconds * 1000);
  const fee = position ? (position.balance * BREAK_PENALTY_PERCENT) / 100 : 0;
  const choices = autoSaveChoices();
  const rhythm = choices.find((e) => e.id === every)!;
  // The middle choice unless one that this rhythm offers was tapped.
  const preset = (rhythm.times as readonly number[]).find((t) => t === count) ?? rhythm.times[rhythm.times.length - 2];
  const times = own === null ? preset : Number(own);
  const badTimes = panel.type === "auto" && !timesAllowed(rhythm, times);

  const copy = {
    "new-lock": { title: "Lock money away", text: "It stays put until the date you pick.", button: "Lock it" },
    "new-target": { title: "Set a savings goal", text: "Choose what you are saving for and add to it over time.", button: "Create goal" },
    deposit: { title: `Add to ${position?.name}`, text: "Moves money into this plan.", button: "Add money" },
    withdraw: { title: `Take out of ${position?.name}`, text: "Moves money out of this plan.", button: "Take out" },
    break: { title: `Open “${position?.name}” early?`, text: "This ends the lock and returns your money now.", button: "Open early" },
    auto: { title: `Auto-save into ${position?.name}`, text: "Coven moves money from Main for you. Approve once with your PIN.", button: "Turn on auto-save" },
    "stop-auto": { title: `Stop auto-save into ${position?.name}?`, text: "Nothing more will be moved. What you have saved stays where it is.", button: "Stop auto-save" },
  }[panel.type];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (tooMuch || badLength || badTimes) return;
    const accountId = accounts ? source || null : undefined;
    if (panel.type === "auto") onSubmit({ action: "auto-save", positionId: panel.position.id, amountUsdc: amount, every, times });
    else if (panel.type === "stop-auto") onSubmit({ action: "stop-auto-save", positionId: panel.position.id });
    else if (panel.type === "new-lock") onSubmit({ action: "open-lock", name, duration, days: duration === "custom" ? days : undefined, amountUsdc: amount, accountId });
    else if (panel.type === "new-target") {
      onSubmit({ action: "open-target", name, goalUsdc: goal, targetDate: date, amountUsdc: amount, accountId });
    } else if (panel.type === "break") onSubmit({ action: "break-lock", positionId: panel.position.id, accountId });
    else onSubmit({ action: panel.type, positionId: panel.position.id, amountUsdc: amount, accountId });
  }

  return (
    <Sheet label={copy.title} busy={busy} onClose={onClose}>
        <form onSubmit={submit} className="space-y-5 p-5">
          <div>
            <h2 className="text-lg font-extrabold text-ink">{copy.title}</h2>
            <p className="mt-1 text-sm text-ink-soft">{copy.text}</p>
          </div>

          {(panel.type === "new-lock" || panel.type === "new-target") && (
            <div className="space-y-2">
              <Input label="Give it a name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
              <div className="flex flex-wrap gap-2">
                {(panel.type === "new-lock" ? LOCK_NAMES : GOAL_NAMES).map((n) => (
                  <Chip key={n} on={name === n} onClick={() => setName(n)}>
                    {n}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {panel.type === "new-target" && (
            <>
              <Input label="How much do you want to save?" prefix="$" inputMode="decimal" value={goal} onChange={(e) => setGoal(amountOnly(e.target.value))} required />
              <fieldset className="space-y-2">
                <legend className="mb-2 text-xs font-semibold text-ink-soft">By when?</legend>
                <div className="flex flex-wrap gap-2">
                  {GOAL_DATES.map((d) => (
                    <Chip key={d.label} on={date === monthsFromNow(d.months)} onClick={() => setDate(monthsFromNow(d.months))}>
                      {d.label}
                    </Chip>
                  ))}
                </div>
                <Input type="date" aria-label="Goal date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} required />
              </fieldset>
            </>
          )}

          {panel.type === "new-lock" && (
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-ink-soft">Lock for how long?</legend>
              <div className="flex flex-wrap gap-2">
                {LOCK_DURATIONS.map((d) => (
                  <Chip key={d.id} on={duration === d.id} onClick={() => setDuration(d.id)}>
                    {d.label}
                  </Chip>
                ))}
                <Chip on={duration === "custom"} onClick={() => setDuration("custom")}>
                  Choose my own
                </Chip>
              </div>
              {duration === "custom" && (
                <div className="mt-3 space-y-2">
                  <Input
                    label="How long?"
                    inputMode="numeric"
                    placeholder="45"
                    value={length}
                    onChange={(e) => setLength(e.target.value.replace(/[^0-9]/g, ""))}
                    error={length && badLength ? "Lock for between 1 day and 1 year" : undefined}
                    required
                  />
                  <div className="flex flex-wrap gap-2">
                    {LOCK_UNITS.map((u) => (
                      <Chip key={u.id} on={unit === u.id} onClick={() => setUnit(u.id)}>
                        {u.id}
                      </Chip>
                    ))}
                  </div>
                </div>
              )}
            </fieldset>
          )}

          {accounts && panel.type !== "auto" && panel.type !== "stop-auto" && (
            <AccountPicker
              label={returns ? "Send it to" : "From which account?"}
              value={source}
              onChange={setPicked}
              options={[
                { id: "", name: "Main", balance: Math.max(0, accounts.unassigned) },
                ...accounts.accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance })),
              ].map((o) => ({ ...o, disabled: !returns && o.balance <= 0 }))}
            />
          )}

          {panel.type !== "break" && panel.type !== "stop-auto" && (
            <div className="space-y-2">
              <Input
                label={panel.type === "new-target" ? "Add something now (optional)" : panel.type === "auto" ? "How much each time?" : "How much?"}
                prefix="$"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(amountOnly(e.target.value))}
                required={panel.type !== "new-target"}
                error={tooMuch ? (panel.type === "withdraw" ? "That is more than you have saved here" : `That is more than ${sourceName} holds`) : undefined}
                hint={limit === null ? undefined : hidden ? "Balance hidden" : `${panel.type === "withdraw" ? "Saved here" : `In ${sourceName}`}: ${formatUSDC(limit)}`}
              />
              <div className="flex flex-wrap gap-2">
                {QUICK_AMOUNTS.filter((q) => limit === null || q <= limit).map((q) => (
                  <Chip key={q} on={amount === String(q)} onClick={() => setAmount(String(q))}>
                    ${q}
                  </Chip>
                ))}
                {limit !== null && limit > 0 && (
                  <Chip on={amount === String(limit)} onClick={() => setAmount(String(limit))}>
                    All
                  </Chip>
                )}
              </div>
            </div>
          )}

          {panel.type === "auto" && (
            <>
              <fieldset>
                <legend className="mb-2 text-xs font-semibold text-ink-soft">How often?</legend>
                <div className="flex flex-wrap gap-2">
                  {choices.map((e) => (
                    <Chip key={e.id} on={every === e.id} onClick={() => setEvery(e.id)}>
                      {e.label}
                    </Chip>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs font-semibold text-ink-soft">How many times?</legend>
                <div className="flex flex-wrap gap-2">
                  {rhythm.times.map((t) => (
                    <Chip key={t} on={own === null && times === t} onClick={() => { setOwn(null); setCount(t); }}>
                      {t} times
                    </Chip>
                  ))}
                  <Chip on={own !== null} onClick={() => setOwn(String(times))}>
                    Other
                  </Chip>
                </div>
                {own !== null && (
                  <div className="mt-3">
                    <Input
                      label="Number of times"
                      inputMode="numeric"
                      value={own}
                      onChange={(e) => setOwn(e.target.value.replace(/[^0-9]/g, ""))}
                      error={own && badTimes ? `Choose between 1 and ${rhythm.max}` : undefined}
                      required
                    />
                  </div>
                )}
              </fieldset>
              <p className="rounded-lg bg-surface-2 px-3.5 py-3 text-sm text-ink-soft">
                {Number(amount) > 0 && !badTimes ? (
                  <>
                    The first <strong className="text-ink">{formatUSDC(amount)}</strong> moves now, then {rhythm.each}, up to{" "}
                    <strong className="text-ink">{formatUSDC(Number(amount) * times)}</strong> in total.
                  </>
                ) : (
                  <>The first one moves as soon as you turn it on.</>
                )}{" "}
                If Main is short, it waits and tells you. You can stop any time.
              </p>
              {!badTimes && (
                <Coverage draft={{ key: `save:${position!.id}`, from: "main", to: null, amount: Number(amount), step: rhythm.seconds * 1000, times }} />
              )}
            </>
          )}

          {panel.type === "new-lock" && (
            <p className="rounded-lg bg-surface-2 px-3.5 py-3 text-sm text-ink-soft">
              You can take it out from <strong className="text-ink">{badLength ? "the date you pick" : duration === "10m" ? "10 minutes from now" : day(unlocks)}</strong>. Opening it
              earlier costs a {BREAK_PENALTY_PERCENT}% fee.
            </p>
          )}

          {panel.type === "break" && (
            <dl className="space-y-2 rounded-lg bg-surface-2 px-4 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Locked</dt>
                <dd className="amount font-bold text-ink">{formatUSDC(position!.balance)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">Early fee ({BREAK_PENALTY_PERCENT}%)</dt>
                <dd className="amount font-bold text-neg">−{formatUSDC(fee)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-2">
                <dt className="font-bold text-ink">You get back</dt>
                <dd className="amount font-extrabold text-ink">{formatUSDC(position!.balance - fee)}</dd>
              </div>
            </dl>
          )}

          {error && <Alert>{error}</Alert>}
          {busy && <Alert tone="info">{progress}</Alert>}

          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              {panel.type === "break" ? "Keep it locked" : panel.type === "stop-auto" ? "Keep it on" : "Cancel"}
            </Button>
            <Button type="submit" fullWidth variant={panel.type === "break" || panel.type === "stop-auto" ? "danger" : "primary"} loading={busy} disabled={tooMuch || badLength || badTimes}>
              {copy.button}
            </Button>
          </div>
          <p className="text-center text-xs text-ink-mute">You will confirm with your PIN. Nothing moves until you do.</p>
        </form>
    </Sheet>
  );
}
