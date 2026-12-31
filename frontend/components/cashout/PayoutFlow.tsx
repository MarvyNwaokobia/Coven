"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import RecipientForm from "@/components/cashout/RecipientForm";
import AppShell from "@/components/AppShell";
import { AmountPad } from "@/components/NumberPad";
import { Chip } from "@/components/Sheet";
import Stepper from "@/components/Stepper";
import { BanknoteIcon, CheckCircleIcon, ChevronRightIcon, PlusIcon } from "@/components/Icons";
import { Alert, AmountInput, Button, Card } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatLocal, formatUSDC } from "@/lib/format";
import { payoutCountry, pretendProvider, PURPOSES, quotePayout, recipientLine, type PayoutProvider, type Recipient } from "@/lib/payout";
import { useAuth } from "@/lib/useAuth";

const provider: PayoutProvider = pretendProvider;
const STEPS = ["To", "Amount", "Confirm"];
type Step = "to" | "amount" | "confirm" | "done";
type Who = "mine" | "other";

/** Saved on this device only, while there is no real provider to keep them for. */
const KEY: Record<Who, string> = { mine: "coven.demo.payout.mine", other: "coven.demo.payout.recent" };
const read = (who: Who): Recipient[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY[who]) ?? "[]");
  } catch {
    return [];
  }
};

export default function PayoutFlow() {
  const { user } = useAuth();
  const [who, setWho] = useState<Who>("mine");
  const [step, setStep] = useState<Step>("to");
  const [saved, setSaved] = useState<Recipient[]>([]);
  const [adding, setAdding] = useState(false);
  const [to, setTo] = useState<Recipient | null>(null);
  const [amount, setAmount] = useState("");
  const [typedIn, setTypedIn] = useState<"local" | "usdc">("local");
  const [balance, setBalance] = useState<number | null>(null);
  const [rate, setRate] = useState<{ code: string; value: number } | null>(null);
  const [purpose, setPurpose] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");

  useEffect(() => setSaved(read(who)), [who]);

  const country = to ? payoutCountry(to.country) : null;
  const currency = country?.currency;

  useEffect(() => {
    if (!user || !currency) return;
    let stale = false;
    api<{ usdc: string; rate: number | null }>(`/api/balance?currency=${currency}`)
      .then((b) => {
        if (stale) return;
        setBalance(Number(b.usdc));
        if (b.rate) setRate({ code: currency, value: b.rate });
        else setError("We can't get today's exchange rate. Try again shortly.");
      })
      .catch(() => !stale && setError("Could not load your balance and today's rate."));
    return () => {
      stale = true;
    };
  }, [user, currency]);

  const typed = Number(amount) || 0;
  const value = rate && rate.code === currency ? rate.value : 0;
  const quote = typed > 0 && value ? quotePayout(typed, typedIn, value) : null;
  const short = quote !== null && balance !== null && quote.pay > balance;
  const ready = quote !== null && quote.pay > 0 && quote.receive > 0 && balance !== null && !short;
  const local = (n: number) => formatLocal(n, country?.symbol, 2);

  function pick(r: Recipient) {
    setTo(r);
    setAdding(false);
    setAmount("");
    setChecked(false);
    setError("");
    setStep("amount");
  }

  function keep(r: Recipient) {
    const list = [r, ...read(who).filter((x) => x.number !== r.number)].slice(0, 5);
    try {
      localStorage.setItem(KEY[who], JSON.stringify(list));
    } catch {
      /* private mode: kept for this visit only */
    }
    setSaved(list);
    pick(r);
  }

  function restart(next: Who = who) {
    setWho(next);
    setSaved(read(next));
    setStep("to");
    setTo(null);
    setAdding(false);
    setPurpose("");
    setError("");
  }

  async function send() {
    if (!quote || !to) return;
    setBusy(true);
    setError("");
    try {
      setReference((await provider.send(quote, to)).reference);
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      setBusy(false);
    }
  }

  const back = busy || step === "to" || step === "done" ? undefined : () => setStep(step === "confirm" ? "amount" : "to");

  return (
    <AppShell title="Cash out" back flow onBack={back}>
      <div className="mx-auto max-w-lg space-y-4">
        <p className="rounded-xl border border-warn-line bg-warn-soft px-4 py-2.5 text-xs font-semibold text-ink">Demo. No money moves.</p>
        {step !== "done" && <Stepper steps={STEPS} current={["to", "amount", "confirm"].indexOf(step)} onStep={busy ? undefined : (i) => setStep((["to", "amount", "confirm"] as const)[i])} />}

        {step === "to" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Chip on={who === "mine"} onClick={() => restart("mine")}>My account</Chip>
              <Chip on={who === "other"} onClick={() => restart("other")}>Someone else</Chip>
            </div>
            {saved.length > 0 && !adding && (
              <>
                <p className="text-sm font-bold text-ink">{who === "mine" ? "Your accounts" : "Paid before"}</p>
                {saved.map((r) => (
                  <button key={r.number} type="button" onClick={() => pick(r)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface p-4 text-left shadow-e1 hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    <BanknoteIcon className="h-5 w-5 shrink-0 text-ink-soft" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-ink">{r.name}</span>
                      <span className="tnum block truncate text-xs text-ink-soft">{recipientLine(r)} · {payoutCountry(r.country).currency}</span>
                    </span>
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-ink-mute" />
                  </button>
                ))}
                <Button variant="secondary" fullWidth icon={<PlusIcon className="h-4 w-4" />} onClick={() => setAdding(true)}>
                  {who === "mine" ? "Add another account" : "Pay someone new"}
                </Button>
              </>
            )}
            {(adding || saved.length === 0) && <RecipientForm key={who} mine={who === "mine"} onDone={keep} />}
          </div>
        )}

        {step === "amount" && to && country && (
          <div className="space-y-3">
            <Card className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{to.name}</span>
                <span className="tnum block truncate text-xs text-ink-soft">{recipientLine(to)}</span>
              </span>
              <button type="button" onClick={() => setStep("to")} className="min-h-11 cursor-pointer px-2 text-xs font-bold text-accent">Change</button>
            </Card>
            <div className="grid grid-cols-2 gap-2">
              <Chip on={typedIn === "local"} onClick={() => { setTypedIn("local"); setAmount(""); }}>They get {country.currency}</Chip>
              <Chip on={typedIn === "usdc"} onClick={() => { setTypedIn("usdc"); setAmount(""); }}>I pay USDC</Chip>
            </div>
            <AmountInput
              value={amount}
              onChange={setAmount}
              autoFocus
              symbol={typedIn === "local" ? country.symbol.trim() : "$"}
              currency={typedIn === "local" ? country.currency : "USDC"}
              secondary={<p className="tnum text-xs font-semibold text-ink-soft">{balance === null ? "Checking your balance…" : `Available ${formatUSDC(balance)}`}</p>}
            />
            <p role={short ? "alert" : undefined} className={`tnum flex min-h-6 items-center justify-center text-center text-xs font-semibold ${short ? "text-neg" : "text-ink-soft"}`}>
              {!quote ? null : short ? `This needs ${formatUSDC(quote.pay)}, more than you have.` : typedIn === "local" ? `You pay ${formatUSDC(quote.pay)}` : `They get about ${local(quote.receive)}`}
            </p>
            {error && <Alert>{error}</Alert>}
            <AmountPad value={amount} onChange={setAmount}>
              <Button fullWidth size="lg" disabled={!ready} onClick={() => setStep("confirm")}>
                {!typed ? "Enter an amount" : short ? "Not enough" : "Continue"}
              </Button>
            </AmountPad>
          </div>
        )}

        {step === "confirm" && to && country && quote && (
          <div className="space-y-3">
            <Card className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-mute">{who === "mine" ? "You receive" : `${to.name} receives`}</p>
              <p className="amount break-words text-3xl font-extrabold tracking-tight text-ink">{local(quote.receive)}</p>
              <dl className="space-y-2 border-t border-line pt-3 text-xs">
                {[
                  ["To", recipientLine(to)],
                  ["Name", to.name],
                  ["Country", country.name],
                  ["Exchange rate", `1 USDC = ${local(value)}`],
                  ["Fee (1%, included)", formatUSDC(quote.fee)],
                  ["You pay", formatUSDC(quote.pay)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-ink-soft">{k}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            {who === "other" && (
              <>
                <div className="space-y-2">
                  <p className="text-sm font-bold text-ink">What is it for?</p>
                  <div className="flex flex-wrap gap-2">
                    {PURPOSES.map((p) => (
                      <Chip key={p} on={purpose === p} onClick={() => setPurpose(p)}>{p}</Chip>
                    ))}
                  </div>
                </div>
                <label className="flex items-start gap-3 rounded-2xl border border-warn-line bg-warn-soft/40 p-3.5 text-xs text-ink">
                  <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-current" />
                  <span>I have checked the number and name with them. We can&apos;t look up who owns it, and money sent to the wrong one may not come back.</span>
                </label>
              </>
            )}
            {error && <Alert>{error}</Alert>}
            <Button size="lg" fullWidth loading={busy} disabled={!ready || (who === "other" && (!checked || !purpose))} onClick={send}>
              {who === "other" && !purpose ? "Say what it is for" : who === "other" && !checked ? "Confirm you have checked" : `Pay ${formatUSDC(quote.pay)}`}
            </Button>
          </div>
        )}

        {step === "done" && to && quote && (
          <Card className="space-y-3 text-center">
            <CheckCircleIcon className="mx-auto h-10 w-10 text-pos" />
            <p className="text-lg font-extrabold text-ink">{local(quote.receive)} on its way</p>
            <p className="text-sm text-ink-soft">
              To {to.name}, {recipientLine(to)}. In the real thing {formatUSDC(quote.pay)} would leave your balance.
            </p>
            <p className="tnum text-xs text-ink-mute">Reference {reference}</p>
            <Button fullWidth onClick={() => restart()}>Make another</Button>
            <Link href="/home" className="block min-h-9 text-sm font-bold text-accent">Back to Home</Link>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
