"use client";

import { useEffect, useState } from "react";
import PayFrom from "@/components/accounts/PayFrom";
import LocalQuote from "@/components/LocalQuote";
import SpareNote, { skipSpare } from "@/components/SpareNote";
import PaidFor, { chosenCategory, saveCategory } from "@/components/PaidFor";
import PaymentSteps from "@/components/PaymentSteps";
import SafetyNotes from "@/components/SafetyNotes";
import Sheet from "@/components/Sheet";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { approveTransfer } from "@/lib/circle/pay";
import { paySplitShare } from "@/lib/circle/splits";
import { formatUSDC } from "@/lib/format";
import type { AccountsSummary } from "@/lib/accounts";
import type { Owed } from "@/lib/owed";
import { checkAmount } from "@/lib/sendFrom";
import { useWallet } from "@/lib/useWallet";
import { useBalanceHidden } from "@/lib/useBalanceHidden";

/**
 * Paying something you owe, start to finish: how much, from where, what for, then the PIN.
 * A split share is a set amount; a request takes whatever you choose to send.
 */
export default function PaySheet({ owed, onClose, onPaid }: { owed: Owed; onClose: () => void; onPaid: () => void }) {
  const request = owed.kind === "request";
  const [typed, setTyped] = useState(String(owed.amount));
  const [accounts, setAccounts] = useState<AccountsSummary["accounts"]>([]);
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState<string | null | undefined>(undefined);
  const [detail, setDetail] = useState("");
  // A request from someone new has to be recognised before there is anything to pay with.
  const [trusted, setTrusted] = useState(!request || owed.known !== false);
  const [stage, setStage] = useState<"pin" | "confirming" | null>(null);
  const [done, setDone] = useState("");
  const [noSpare, setNoSpare] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AccountsSummary>("/api/accounts").then((s) => setAccounts(s.accounts ?? [])).catch(() => {});
  }, []);

  const amount = request ? Number(typed) || 0 : owed.amount;
  const difference = Math.round((amount - owed.amount) * 100) / 100;
  const from = accounts.some((a) => a.id === account && a.balance >= amount) ? account : "";
  // Nothing over what is there gets as far as the PIN, the same rule as Send.
  const wallet = useWallet();
  const assigned = accounts.reduce((sum, a) => sum + a.balance, 0);
  const picked = accounts.find((a) => a.id === from);
  const source = picked
    ? { id: picked.id, name: picked.name, balance: picked.balance }
    : { id: "", name: "Main", balance: wallet === null ? null : Math.max(0, wallet - assigned) };
  const [hidden] = useBalanceHidden(from || "main");
  const stop = checkAmount(amount, source, wallet, (n) => (hidden ? "that much" : formatUSDC(n))).stop;

  async function pay() {
    setStage("pin");
    setError("");
    try {
      let paymentId: string | undefined;
      if (request) {
        await approveTransfer({ kind: "request", requestId: owed.id, amountUsdc: amount });
        setStage("confirming");
        paymentId = (await api<{ payment: { id: string } }>(`/api/payments/${owed.id}/pay`, { json: { amountUsdc: amount } })).payment.id;
      } else if (owed.escrow) {
        ({ paymentId } = await paySplitShare(owed.id));
      } else {
        await approveTransfer({ kind: "split", splitId: owed.id });
        setStage("confirming");
        paymentId = (await api<{ payment?: { id: string } }>(`/api/splits/${owed.id}/pay`, { json: {} })).payment?.id;
      }
      if (noSpare && paymentId) await skipSpare(paymentId).catch(() => {});
      await saveCategory(paymentId, chosenCategory(category, owed.what), detail);
      let note = `You paid @${owed.username} ${formatUSDC(amount)}.`;
      if (from && paymentId) {
        await api("/api/accounts/spend", { json: { accountId: from, paymentId } }).catch(() => {
          note += " It could not be taken off your account; move it out on the Accounts page.";
        });
      }
      setDone(note);
      onPaid();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setStage(null);
    }
  }

  return (
    <Sheet label={`Pay @${owed.username}`} busy={stage !== null} onClose={onClose}>
      <div className="space-y-4 p-5">
        {done ? (
          <>
            <p className="text-base font-bold text-pos">✓ Paid</p>
            <p className="text-sm text-ink-soft">{done}</p>
            <Button size="lg" fullWidth onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <div>
              <p className="text-base font-bold text-ink">Pay @{owed.username}</p>
              <p className="text-xs text-ink-soft">
                {request ? "Asked for" : "Your share is"} {formatUSDC(owed.amount)}
                {owed.what ? ` · “${owed.what}”` : ""}
              </p>
            </div>
            <SafetyNotes known={owed.known} warnings={owed.warnings} first={request ? "You have never paid them before." : ""} />

            {!trusted ? (
              <>
                <p className="text-sm text-ink-soft">Money you send cannot be taken back. Only continue if you know who this is.</p>
                <div className="flex gap-2.5">
                  <Button variant="secondary" size="lg" className="flex-1" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button size="lg" className="flex-1" onClick={() => setTrusted(true)}>
                    I know them
                  </Button>
                </div>
              </>
            ) : (
              <>
                {request && (
                  <Input
                    label="How much are you paying?"
                    prefix="$"
                    inputMode="decimal"
                    value={typed}
                    disabled={stage !== null}
                    onChange={(e) => setTyped(e.target.value.replace(/[^0-9.]/g, ""))}
                    hint={difference < 0 && amount > 0 ? `${formatUSDC(-difference)} will still be owed` : difference > 0 ? `${formatUSDC(difference)} more than asked` : undefined}
                  />
                )}
                {accounts.length > 0 && <PayFrom compact accounts={accounts} amount={amount} value={from} onChange={setAccount} />}
                <PaidFor value={chosenCategory(category, owed.what)} onChange={setCategory} detail={detail} onDetail={setDetail} />
                <LocalQuote amount={amount} />
                <SpareNote accounts={accounts} amount={amount} skip={noSpare} onSkip={setNoSpare} />
                {stage && <PaymentSteps confirming={stage === "confirming"} />}
                {(error || stop) && <Alert>{error || stop?.replace("to send", "to pay")}</Alert>}
                <Button size="lg" fullWidth loading={stage !== null} disabled={!(amount > 0) || wallet === null || Boolean(stop)} onClick={pay}>
                  {!(amount > 0) ? "Enter an amount" : wallet === null ? "Checking your balance…" : stop ? "Not enough to pay" : `Pay ${formatUSDC(amount)}`}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
