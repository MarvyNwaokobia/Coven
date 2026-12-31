"use client";

import { AmountPad } from "@/components/NumberPad";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import PayoutFlow from "@/components/cashout/PayoutFlow";
import AppShell from "@/components/AppShell";
import SearchPicker from "@/components/SearchPicker";
import {
  Button,
  Card,
  Input,
  AmountInput,
  Alert,
  Skeleton,
} from "@/components/ui";
import Stepper from "@/components/Stepper";
import { BanknoteIcon, PlusIcon, ChevronRightIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { approveTransfer } from "@/lib/circle/pay";
import { useAuth } from "@/lib/useAuth";
import { formatUSDC, formatLocal } from "@/lib/format";
import type { BankAccount } from "@/lib/types";

const STEPS = ["Bank", "Amount", "Confirm"];
const KEYS = ["bank", "amount", "confirm"] as const;
type Step = (typeof KEYS)[number];

/** The two-choice screens run on a developer's computer only, until a payout provider is connected. */
export default function Page() {
  return process.env.NODE_ENV === "development" ? <PayoutFlow /> : <CashoutPage />;
}

function CashoutPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [balance, setBalance] = useState<string | null>(null);
  const [rate, setRate] = useState(0);
  const [amount, setAmount] = useState("");
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [step, setStep] = useState<Step>("bank");
  const [open, setOpen] = useState(true);
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [addingBank, setAddingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankCode: "",
    accountNumber: "",
    accountName: "",
  });
  const [savingBank, setSavingBank] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);
  // Amount already sent to the platform for this cash out. If the payout
  // request fails after the transfer, retrying must not ask them to pay again.
  const [sentAmount, setSentAmount] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    Promise.allSettled([
      api<{ usdc: string; rate: number }>("/api/balance"),
      api<{ accounts: BankAccount[]; banks: { code: string; name: string }[]; available?: boolean }>("/api/banks"),
    ]).then(([b, a]) => {
      if (b.status === "fulfilled") {
        setBalance(b.value.usdc);
        setRate(b.value.rate);
      }
      if (a.status === "fulfilled") {
        setAccounts(a.value.accounts);
        setBanks(a.value.banks);
        setOpen(a.value.available !== false);
        if (a.value.accounts.length === 0) setAddingBank(true);
      } else {
        setAccounts([]);
        setError("Could not load your bank accounts.");
      }
    });
  }, [user]);

  const amt = parseFloat(amount) || 0;
  const fee = amt * 0.01;
  const receiveLocal = (amt - fee) * rate;
  const available = parseFloat(balance ?? "0");
  const overBalance = balance !== null && amt > available;
  const bank = accounts?.find((a) => a.id === selected) ?? null;
  const canContinue = amt > 0 && balance !== null && !overBalance;
  // Once the money has left, the amount and bank stay as they are so a retry cannot send it twice.
  const locked = cashingOut || sentAmount !== null;
  const back = locked || step === "bank" ? undefined : () => go(step === "confirm" ? "amount" : "bank");

  function go(next: Step) {
    setStep(next);
    setError("");
  }

  function choose(id: string) {
    setSelected(id);
    setAddingBank(false);
    go("amount");
  }

  async function addBank() {
    setSavingBank(true);
    setError("");
    try {
      const { account } = await api<{ account: BankAccount }>("/api/banks", {
        json: { ...bankForm, country: "NG", currency: "NGN", isDefault: !accounts?.length },
      });
      setAccounts((a) => [account, ...(a ?? [])]);
      choose(account.id);
      setBankForm({ bankCode: "", accountNumber: "", accountName: "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save bank");
    } finally {
      setSavingBank(false);
    }
  }

  async function cashOut() {
    setCashingOut(true);
    setError("");
    try {
      if (sentAmount !== amt) {
        await approveTransfer({ kind: "cashout", amountUsdc: amt });
        setSentAmount(amt);
      }
      await api("/api/cashout/initiate", {
        json: { amountUsdc: amt, bankAccountId: selected },
      });
      router.replace("/history");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cash out failed");
      setCashingOut(false);
    }
  }

  return (
    <AppShell title="Cash out to bank" back flow onBack={back}>
      <div className="mx-auto max-w-lg space-y-4">
        <Stepper steps={STEPS} current={KEYS.indexOf(step)} onStep={locked ? undefined : (i) => go(KEYS[i])} />

        {!open && step !== "amount" && (
          <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-ink">
            Cash out is not open yet. You can add your bank now, so it is ready when it is.
          </p>
        )}

        {step === "bank" &&
          (accounts === null ? (
            <Skeleton className="h-20 w-full rounded-xl" />
          ) : (
            <div className="space-y-2.5">
              {accounts.length > 0 && <p className="text-sm font-bold text-ink">Where should the money go?</p>}
              {accounts.map((a) => (
                <button
                  key={a.id}
                  onClick={() => choose(a.id)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface p-4 text-left shadow-e1 transition-[border-color,scale] duration-200 ease-out-soft hover:border-line-strong active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-soft">
                    <BanknoteIcon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink">{a.bank_name}</span>
                    <span className="tnum block truncate text-xs text-ink-soft">
                      ···· {a.account_last4} · {a.account_name}
                    </span>
                  </span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-ink-mute" />
                </button>
              ))}

              {addingBank ? (
                <Card className="animate-fade-up space-y-3.5">
                  <p className="text-sm font-bold text-ink">Add a bank account</p>
                  <SearchPicker
                    label="Bank"
                    placeholder="Select your bank"
                    searchLabel="Search banks"
                    value={bankForm.bankCode}
                    onChange={(bankCode) => setBankForm((f) => ({ ...f, bankCode }))}
                    options={banks.map((b) => ({ value: b.code, label: b.name }))}
                  />
                  <Input
                    label="Account number"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0123456789"
                    value={bankForm.accountNumber}
                    onChange={(e) =>
                      setBankForm((f) => ({ ...f, accountNumber: e.target.value.replace(/\D/g, "") }))
                    }
                  />
                  <Input
                    label="Account name"
                    autoCapitalize="words"
                    placeholder="As it appears on your bank statement"
                    value={bankForm.accountName}
                    onChange={(e) => setBankForm((f) => ({ ...f, accountName: e.target.value }))}
                  />
                  <Button
                    fullWidth
                    onClick={addBank}
                    loading={savingBank}
                    disabled={
                      !bankForm.bankCode || !bankForm.accountNumber || !bankForm.accountName
                    }
                  >
                    Save bank account
                  </Button>
                </Card>
              ) : (
                <Button fullWidth variant="secondary" icon={<PlusIcon className="h-4 w-4" />} onClick={() => setAddingBank(true)}>
                  Add another bank account
                </Button>
              )}
              {error && <Alert>{error}</Alert>}
            </div>
          ))}

        {step === "amount" && bank && (
          <div className="space-y-3">
            <Card className="flex items-center gap-3 py-2.5">
              <BanknoteIcon className="h-5 w-5 shrink-0 text-ink-soft" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{bank.bank_name}</span>
                <span className="tnum block truncate text-xs text-ink-soft">
                  ···· {bank.account_last4} · {bank.account_name}
                </span>
              </span>
              <button onClick={() => go("bank")} className="min-h-11 cursor-pointer px-2 text-xs font-bold text-accent">
                Change
              </button>
            </Card>

            <AmountInput
              value={amount}
              onChange={setAmount}
              autoFocus
              secondary={
                balance === null ? (
                  <Skeleton className="h-4 w-24" />
                ) : (
                  <div className="flex items-center justify-center gap-3">
                    <p className="tnum text-xs font-semibold text-ink-soft">Available {formatUSDC(available)}</p>
                    {available > 0 && (
                      <button
                        onClick={() => setAmount(String(available))}
                        className="min-h-9 cursor-pointer rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink-soft transition-colors duration-200 hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                      >
                        Use all
                      </button>
                    )}
                  </div>
                )
              }
            />

            {/* One line, always there, so the keys never end up over it. */}
            <p role={overBalance ? "alert" : undefined} className={`tnum flex min-h-6 items-center justify-center text-center text-xs font-semibold ${overBalance ? "text-neg" : "text-ink-soft"}`}>
              {overBalance ? (
                `You only have ${formatUSDC(available)} to cash out.`
              ) : amt > 0 && rate > 0 ? (
                <>You receive about <strong className="ml-1 text-ink">{formatLocal(receiveLocal)}</strong></>
              ) : null}
            </p>

            <AmountPad value={amount} onChange={setAmount}>
              <Button fullWidth size="lg" disabled={!canContinue} onClick={() => go("confirm")}>
                {!amt ? "Enter an amount" : overBalance ? "Not enough to cash out" : balance === null ? "Checking your balance…" : "Continue"}
              </Button>
            </AmountPad>
          </div>
        )}

        {step === "confirm" && bank && (
          <div className="space-y-4">
            <Card className="animate-fade-up space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-mute">You receive</p>
              <p className="amount text-3xl font-extrabold tracking-tight text-ink">
                {rate > 0 ? formatLocal(receiveLocal) : "—"}
                <span className="ml-1.5 align-middle text-sm font-semibold text-ink-mute">NGN</span>
              </p>
              <dl className="space-y-2 border-t border-line pt-3 text-xs">
                {[
                  ["To", `${bank.bank_name} ···· ${bank.account_last4}`],
                  ["Name", bank.account_name],
                  ["You send", formatUSDC(amt)],
                  ["Exchange rate", rate > 0 ? `1 USDC = ₦${rate.toLocaleString()}` : "Not available"],
                  ["Platform fee (1%)", formatUSDC(fee)],
                  ["Estimated arrival", "1–2 business days"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-ink-soft">{k}</dt>
                    <dd className="text-right font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            {error && <Alert>{error}</Alert>}
            <div className="flex gap-3">
              <Button variant="secondary" size="lg" disabled={locked} onClick={() => go("amount")}>
                Back
              </Button>
              <Button size="lg" className="flex-1" onClick={cashOut} loading={cashingOut} disabled={!open || !canContinue}>
                {!open ? "Not open yet" : rate > 0 ? `Cash out ${formatLocal(receiveLocal)}` : "Cash out"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
