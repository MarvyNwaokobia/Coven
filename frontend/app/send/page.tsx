"use client";

import PersonAvatar from "@/components/PersonAvatar";
import LocalQuote from "@/components/LocalQuote";
import SpareNote, { skipSpare } from "@/components/SpareNote";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import UserSearch from "@/components/UserSearch";
import Nearby from "@/components/Nearby";
import CategoryChips from "@/components/CategoryChips";
import type { Suggestions } from "@/lib/server/categories";
import { categoryFromNote, categoryLabel, OVERALL } from "@/lib/categories";
import { budgetState, thisMonth, type Budget } from "@/lib/budgets";
import PaymentSuccess from "@/components/PaymentSuccess";
import Stepper from "@/components/Stepper";
import PaymentSteps from "@/components/PaymentSteps";
import { AmountPad } from "@/components/NumberPad";
import SendFrom from "@/components/accounts/SendFrom";
import { checkAmount, type Source } from "@/lib/sendFrom";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { Button, Input, Card, AmountInput, Alert } from "@/components/ui";
import { SendIcon } from "@/components/Icons";
import SafetyNotes from "@/components/SafetyNotes";
import type { Safety } from "@/lib/safety";
import { api } from "@/lib/api-client";
import { approveTransfer } from "@/lib/circle/pay";
import { useAuth } from "@/lib/useAuth";
import { formatUSDC } from "@/lib/format";
import type { AccountsSummary } from "@/lib/accounts";
import type { Payment } from "@/lib/types";

const STEPS = ["Who", "Amount", "Confirm"];
const KEYS = ["who", "amount", "confirm"] as const;
const PRESETS = [5, 10, 20, 50];

function SendFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();

  // QR scans land here pre-filled: /send?to=alice&amount=20&note=jollof
  const [recipient, setRecipient] = useState<string | null>(params.get("to"));
  const [amount, setAmount] = useState(params.get("amount") ?? "");
  const [note, setNote] = useState(params.get("note") ?? "");
  const [step, setStep] = useState<"who" | "amount" | "confirm">(
    params.get("to") ? "amount" : "who"
  );
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [accounts, setAccounts] = useState<AccountsSummary["accounts"]>([]);
  const [accountId, setAccountId] = useState(params.get("account") ?? "");
  const [accountNote, setAccountNote] = useState("");
  const [wallet, setWallet] = useState<number | null>(null);
  const [walletFailed, setWalletFailed] = useState(false);
  // What the payment is for: optional. `picked` stays undefined until the sender touches the chips.
  const [picked, setPicked] = useState<string | null | undefined>(params.get("category") ?? undefined);
  const [detail, setDetail] = useState("");
  const [tracking, setTracking] = useState<(Suggestions & { to: string }) | null>(null);

  const [budgets, setBudgets] = useState<Budget[]>([]);
  // Money sent cannot be taken back, so someone new to you has to be checked first.
  const [checked, setChecked] = useState<(Safety & { to: string }) | null>(null);
  const [sure, setSure] = useState("");
  useEffect(() => {
    if (!user || !recipient) return;
    let stale = false;
    api<Safety>(`/api/users/check?username=${encodeURIComponent(recipient)}`)
      .then((s) => !stale && setChecked({ ...s, to: recipient }))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [user, recipient]);
  const stranger = checked && checked.to === recipient && checked.known === false ? checked : null;
  useEffect(() => {
    if (!user) return;
    api<{ budgets?: Budget[] }>(`/api/tracking?${thisMonth().query}`).then((m) => setBudgets(m.budgets ?? [])).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !recipient) return;
    let stale = false;
    setPicked(recipient === params.get("to") ? (params.get("category") ?? undefined) : undefined);
    api<Suggestions>(`/api/categories/suggest?to=${encodeURIComponent(recipient)}`)
      .then((s) => !stale && setTracking({ ...s, to: recipient }))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [user, recipient, params]);

  useEffect(() => {
    // Accounts are optional: sending works without them.
    if (!user) return;
    api<AccountsSummary>("/api/accounts").then((s) => setAccounts(s.accounts)).catch(() => {});
    api<{ usdc: string }>("/api/balance").then((b) => setWallet(Number(b.usdc))).catch(() => setWalletFailed(true));
  }, [user]);

  const amt = parseFloat(amount) || 0;
  const assigned = accounts.reduce((sum, a) => sum + a.balance, 0);
  const sources: Source[] = [
    { id: "", name: "Main", balance: wallet === null ? null : Math.max(0, wallet - assigned) },
    ...accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance })),
  ];
  const source = sources.find((s) => s.id === accountId) ?? sources[0];
  const from = source.id;
  const [hidden] = useBalanceHidden(from || "main");
  const check = checkAmount(amt, source, wallet, (n) => (hidden ? "that much" : formatUSDC(n)));
  const checking = wallet === null && !walletFailed;
  const blocked = !amt || checking || Boolean(check.stop);
  // The back arrow goes back a step, and only leaves from the first one.
  const back =
    step === "confirm" ? () => setStep("amount") : step === "amount" && !params.get("to") ? () => toWho() : undefined;
  function toWho() {
    setRecipient(null);
    setStep("who");
    setError("");
  }
  const stepIndex = { who: 0, amount: 1, confirm: 2 }[step];
  const known = tracking?.to === recipient ? tracking : null;
  const fromNote = categoryFromNote(note);
  const suggestion = known?.suggestion ?? (fromNote ? { category: fromNote, because: "your note" } : (known?.others ?? null));
  const category = picked === undefined ? (suggestion?.category ?? null) : picked;
  const budget = budgets.find((b) => b.category === category);
  const after = budget && budgetState(budget, amt);
  const overall = budgets.find((b) => b.category === OVERALL);
  const overallAfter = overall && budgetState(overall, amt);

  const [noSpare, setNoSpare] = useState(false);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await approveTransfer({ kind: "send", toUsername: recipient!, amountUsdc: amt });
      setConfirming(true);
      const { payment } = await api<{ payment: Payment }>("/api/payments/send", {
        json: { toUsername: recipient, amountUsdc: amt, note, intoAccountId: params.get("into") },
      });
      // First, so nothing loads the accounts and sets money aside before it is left out.
      if (noSpare) await skipSpare(payment.id).catch(() => {});
      if (category && known?.available) {
        // Only a label: if it does not save, it can be chosen later from Your month.
        await api("/api/categories", { method: "PUT", json: { ref: payment.id, category, detail } }).catch(() => {});
      }
      // A scheduled payment moves on to its next date, only if it went to the person it was for.
      if (params.get("scheduled") && recipient === params.get("to")) {
        await api("/api/scheduled", { method: "PUT", json: { id: params.get("scheduled"), from: params.get("turn") } }).catch(() => {});
      }
      if (from) {
        // The money has gone. A failure here must not read as a failed payment.
        await api("/api/accounts/spend", { json: { accountId: from, paymentId: payment.id } }).catch(() =>
          setAccountNote("Sent, but it could not be taken off your account. Move it out on the Accounts page.")
        );
      }
      setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (success && recipient) {
    return (
      <PaymentSuccess
        username={recipient}
        amount={amt}
        warning={accountNote}
        onDone={() => router.replace("/home")}
      />
    );
  }

  return (
    <AppShell title={recipient ? `Send to @${recipient}` : "Send money"} back flow onBack={busy ? () => {} : back}>
      <div className="mx-auto max-w-lg">
        <Stepper steps={STEPS} current={stepIndex} onStep={busy ? undefined : (i) => (i === 0 ? toWho() : setStep(KEYS[i]))} />

        {step === "who" && (
          <div className="mt-6 space-y-4">
            <Nearby
              onSelect={(username) => {
                setRecipient(username);
                setStep("amount");
              }}
            />
            <UserSearch
              recent
              onSelect={(u) => {
                setRecipient(u.username);
                setStep("amount");
              }}
            />
          </div>
        )}

        {step === "amount" && recipient && (
          <div className="mt-4 space-y-3">
            <AmountInput
              value={amount}
              onChange={setAmount}
              autoFocus
              secondary={
                <SendFrom sources={sources} chosen={source} amount={amt} onChange={setAccountId} />
              }
            />

            {/* The reason takes the presets' place, so nothing below moves under the keys. */}
            {check.stop ? (
              <p role="alert" className="flex min-h-9 items-center justify-center text-center text-xs font-semibold text-neg">
                {check.stop}
              </p>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                {PRESETS.map((v) => (
                  <button
                    key={v}
                    onClick={() => setAmount(String(v))}
                    className={`amount min-h-9 cursor-pointer rounded-full border px-4 text-sm font-bold transition-[background-color,border-color,color,translate,scale] duration-200 ease-out-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                      amount === String(v)
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    ${v}
                  </button>
                ))}
              </div>
            )}

            <Input
              label="Note (optional)"
              placeholder="What's it for?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              hint={note.length > 70 ? `${note.length}/100` : undefined}
            />

            <AmountPad value={amount} onChange={setAmount}>
              {/* Back sits beside Continue, so changing your mind about who is always in reach. */}
              <div className="flex gap-2.5">
                <Button variant="secondary" size="lg" onClick={toWho}>
                  Back
                </Button>
                <Button size="lg" className="flex-1" disabled={blocked} onClick={() => setStep("confirm")}>
                  {!amt ? "Enter an amount" : checking ? "Checking your balance…" : check.stop ? "Not enough to send" : "Continue"}
                </Button>
              </div>
            </AmountPad>
          </div>
        )}

        {step === "confirm" && recipient && (
          <div className="animate-fade-up mt-6 space-y-4">
            <Card className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                <PersonAvatar username={recipient} size={48} />
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-ink">@{recipient}</p>
                  <p className="truncate text-xs text-ink-mute">
                    {known?.business ? `${known.business.name}${known.business.category ? ` · sells ${categoryLabel(known.business.category).toLowerCase()}` : ""}` : "Coven balance → Arc"}
                  </p>
                </div>
              </div>

              <dl className="space-y-2.5 border-t border-line pt-4 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-soft">Amount</dt>
                  <dd className="amount text-lg font-extrabold text-ink">
                    {formatUSDC(amt)} <span className="text-xs text-ink-mute">USDC</span>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-soft">From</dt>
                  <dd className="font-semibold text-ink">{source.name}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-soft">Network fee</dt>
                  <dd className="amount font-semibold text-pos">$0.00</dd>
                </div>
                {note && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="shrink-0 text-ink-soft">Note</dt>
                    <dd className="truncate text-right font-medium text-ink">“{note}”</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2.5">
                  <dt className="font-bold text-ink">They receive</dt>
                  <dd className="amount text-lg font-extrabold text-ink">{formatUSDC(amt)}</dd>
                </div>
              </dl>
              <LocalQuote amount={amt} />
              <SpareNote accounts={accounts} amount={amt} skip={noSpare} onSkip={setNoSpare} />
            </Card>

            {known?.available && (
              <section aria-label="What is this for?" className="space-y-2">
                <p className="text-sm font-bold text-ink">
                  What is this for? <span className="font-medium text-ink-mute">Optional</span>
                </p>
                {picked === undefined && suggestion && (
                  <p className="text-xs text-ink-soft">
                    We picked {categoryLabel(suggestion.category)} from {suggestion.because}.
                  </p>
                )}
                <CategoryChips value={category} onChange={setPicked} detail={detail} onDetail={setDetail} />
                {budget && after && after.level !== "ok" && (
                  <p role="status" className={`rounded-xl px-3 py-2.5 text-xs font-semibold ${after.level === "over" ? "bg-neg-soft text-neg" : "bg-warn-soft text-warn"}`}>
                    {after.level === "over"
                      ? `This goes ${formatUSDC(after.over)} over your ${categoryLabel(budget.category)} limit. You can still send it.`
                      : `This takes your ${categoryLabel(budget.category)} money to ${after.percent}% of its limit.`}
                  </p>
                )}
              </section>
            )}

            {overallAfter && overallAfter.level !== "ok" && (
              <p role="status" className={`rounded-xl px-3 py-2.5 text-xs font-semibold ${overallAfter.level === "over" ? "bg-neg-soft text-neg" : "bg-warn-soft text-warn"}`}>
                {overallAfter.level === "over"
                  ? `This goes ${formatUSDC(overallAfter.over)} over your limit for the month. You can still send it.`
                  : `This takes your month to ${overallAfter.percent}% of its limit.`}
              </p>
            )}

            {stranger && (
              <section aria-label="Check before sending" className="space-y-2 rounded-2xl border border-warn-line bg-warn-soft/40 p-3.5">
                <p className="text-sm font-bold text-ink">First time paying @{recipient}</p>
                <p className="text-xs text-ink-soft">Money you send cannot be taken back. Check this is the right person.</p>
                <SafetyNotes known={false} warnings={stranger.warnings} first="" />
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={sure === recipient} onChange={(e) => setSure(e.target.checked ? recipient : "")} />
                  I have checked, this is who I mean
                </label>
              </section>
            )}

            {busy && <PaymentSteps confirming={confirming} />}
            {(error || check.stop) && <Alert>{error || check.stop}</Alert>}

            <div className="flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                disabled={busy}
                onClick={() => setStep("amount")}
              >
                Back
              </Button>
              <Button
                fullWidth
                size="lg"
                icon={<SendIcon className="h-4 w-4" />}
                loading={busy}
                disabled={Boolean(check.stop) || Boolean(stranger && sure !== recipient)}
                onClick={confirm}
              >
                {busy ? (confirming ? "Confirming…" : "Waiting for PIN…") : `Send ${formatUSDC(amt)}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function SendPage() {
  return (
    <Suspense>
      <SendFlow />
    </Suspense>
  );
}
