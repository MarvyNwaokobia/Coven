"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import UserSearch from "@/components/UserSearch";
import PaymentSuccess from "@/components/PaymentSuccess";
import Stepper from "@/components/Stepper";
import { AmountPad } from "@/components/NumberPad";
import SendFrom from "@/components/accounts/SendFrom";
import { checkAmount, type Source } from "@/lib/sendFrom";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { Button, Input, Card, Avatar, AmountInput, Alert } from "@/components/ui";
import { SendIcon } from "@/components/Icons";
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
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [accounts, setAccounts] = useState<AccountsSummary["accounts"]>([]);
  const [accountId, setAccountId] = useState(params.get("account") ?? "");
  const [accountNote, setAccountNote] = useState("");
  const [wallet, setWallet] = useState<number | null>(null);

  useEffect(() => {
    // Accounts are optional: sending works without them.
    if (!user) return;
    api<AccountsSummary>("/api/accounts").then((s) => setAccounts(s.accounts)).catch(() => {});
    api<{ usdc: string }>("/api/balance").then((b) => setWallet(Number(b.usdc))).catch(() => {});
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
  const stepIndex = { who: 0, amount: 1, confirm: 2 }[step];

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await approveTransfer({ kind: "send", toUsername: recipient!, amountUsdc: amt });
      const { payment } = await api<{ payment: Payment }>("/api/payments/send", {
        json: { toUsername: recipient, amountUsdc: amt, note, intoAccountId: params.get("into") },
      });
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
    <AppShell title={recipient ? `Send to @${recipient}` : "Send money"} back flow>
      <div className="mx-auto max-w-lg">
        <Stepper steps={STEPS} current={stepIndex} onStep={busy ? undefined : (i) => setStep(KEYS[i])} />

        {step === "who" && (
          <div className="mt-6">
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
                <>
                  <SendFrom sources={sources} chosen={source} amount={amt} onChange={setAccountId} />
                  {(check.stop || check.note) && (
                    <p role="alert" className={`mt-2 text-xs font-semibold ${check.stop ? "text-neg" : "text-ink-soft"}`}>
                      {check.stop ?? check.note}
                    </p>
                  )}
                </>
              }
            />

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

            <Input
              label="Note (optional)"
              placeholder="What's it for?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              hint={note.length > 70 ? `${note.length}/100` : undefined}
            />

            <AmountPad value={amount} onChange={setAmount} />

            <Button fullWidth size="lg" disabled={!amt || Boolean(check.stop)} onClick={() => setStep("confirm")}>
              {!amt ? "Enter an amount" : check.stop ? "Not enough to send" : "Continue"}
            </Button>
          </div>
        )}

        {step === "confirm" && recipient && (
          <div className="animate-fade-up mt-6 space-y-4">
            <Card className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                <Avatar username={recipient} size={48} />
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-ink">@{recipient}</p>
                  <p className="text-xs text-ink-mute">Coven balance → Arc</p>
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
            </Card>

            {error && <Alert>{error}</Alert>}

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
                onClick={confirm}
              >
                {busy ? "Waiting for PIN…" : `Send ${formatUSDC(amt)}`}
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
