"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import PayFrom from "@/components/accounts/PayFrom";
import AppShell from "@/components/AppShell";
import InvoiceStatusBadge from "@/components/InvoiceStatusBadge";
import { PageLoader } from "@/components/Loader";
import LocalQuote from "@/components/LocalQuote";
import SpareNote, { skipSpare } from "@/components/SpareNote";
import PaidFor, { chosenCategory, saveCategory } from "@/components/PaidFor";
import PaymentSteps from "@/components/PaymentSteps";
import RequestSafety from "@/components/RequestSafety";
import SafetyNotes from "@/components/SafetyNotes";
import { Alert, Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { approveTransfer } from "@/lib/circle/pay";
import { formatIn, formatUSDC } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { useWallet } from "@/lib/useWallet";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { checkAmount } from "@/lib/sendFrom";
import { MAX_INVOICE_NOTE, type Invoice } from "@/lib/invoices";
import type { AccountsSummary } from "@/lib/accounts";

const day = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Paying: from where, what for, then the PIN. The same checks as paying a request. */
function Pay({ invoice, onPaid }: { invoice: Invoice; onPaid: () => void }) {
  const [accounts, setAccounts] = useState<AccountsSummary["accounts"]>([]);
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState<string | null | undefined>(undefined);
  const [detail, setDetail] = useState("");
  const [trusted, setTrusted] = useState(invoice.known !== false);
  const [stage, setStage] = useState<"pin" | "confirming" | null>(null);
  const [error, setError] = useState("");
  const wallet = useWallet();

  useEffect(() => {
    api<AccountsSummary>("/api/accounts").then((s) => setAccounts(s.accounts ?? [])).catch(() => {});
  }, []);

  // A local price has no USDC amount until the server has held one.
  const [quoted, setQuoted] = useState(0);
  const [noSpare, setNoSpare] = useState(false);
  const amount = invoice.currency ? quoted : invoice.total;
  const quote = useCallback(async () => (await api<{ amount: number }>(`/api/invoices/${invoice.id}`, { json: { action: "quote" } })).amount, [invoice.id]);

  useEffect(() => {
    if (invoice.currency) quote().then(setQuoted).catch((e) => setError(e instanceof Error ? e.message : "Could not get the rate"));
  }, [invoice.currency, quote]);

  const from = accounts.some((a) => a.id === account && a.balance >= amount) ? account : "";
  const assigned = accounts.reduce((sum, a) => sum + a.balance, 0);
  const picked = accounts.find((a) => a.id === from);
  const source = picked
    ? { id: picked.id, name: picked.name, balance: picked.balance }
    : { id: "", name: "Main", balance: wallet === null ? null : Math.max(0, wallet - assigned) };
  const [hidden] = useBalanceHidden(from || "main");
  const stop = checkAmount(amount, source, wallet, (n) => (hidden ? "that much" : formatUSDC(n))).stop;
  const what = invoice.note ?? invoice.items.map((i) => i.name).join(", ");

  async function pay() {
    setStage("pin");
    setError("");
    try {
      if (invoice.currency) {
        const now = await quote();
        if (now !== amount) {
          setQuoted(now);
          setError("The rate changed. Check the new amount, then tap Pay again.");
          return;
        }
      }
      await approveTransfer({ kind: "invoice", invoiceId: invoice.id, amountUsdc: amount });
      setStage("confirming");
      const { payment } = await api<{ payment: { id: string } }>(`/api/invoices/${invoice.id}/pay`, { json: {} });
      if (noSpare) await skipSpare(payment.id).catch(() => {});
      await saveCategory(payment.id, chosenCategory(category, what), detail);
      if (from) await api("/api/accounts/spend", { json: { accountId: from, paymentId: payment.id } }).catch(() => {});
      onPaid();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setStage(null);
    }
  }

  if (!trusted) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-soft">Money you send cannot be taken back. Only continue if you know who this is.</p>
        <Button size="lg" fullWidth onClick={() => setTrusted(true)}>I know them</Button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {accounts.length > 0 && <PayFrom compact accounts={accounts} amount={amount} value={from} onChange={setAccount} />}
      <PaidFor value={chosenCategory(category, what)} onChange={setCategory} detail={detail} onDetail={setDetail} />
      {invoice.currency && amount > 0 && (
        <p className="text-sm text-ink-soft">
          {formatIn(invoice.currency, invoice.localTotal!)} is <strong className="text-ink">{formatUSDC(amount)}</strong>{" "}
          at today&apos;s rate.
        </p>
      )}
      {!invoice.currency && <LocalQuote amount={amount} />}
      <SpareNote accounts={accounts} amount={amount} skip={noSpare} onSkip={setNoSpare} />
      {stage && <PaymentSteps confirming={stage === "confirming"} />}
      {(error || stop) && <Alert>{error || stop?.replace("to send", "to pay")}</Alert>}
      <Button size="lg" fullWidth loading={stage !== null} disabled={!(amount > 0) || wallet === null || Boolean(stop)} onClick={pay}>
        {!(amount > 0) ? "Getting today's rate…" : wallet === null ? "Checking your balance…" : stop ? "Not enough to pay" : `Pay ${formatUSDC(amount)}`}
      </Button>
    </div>
  );
}

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setInvoice((await api<{ invoice: Invoice }>(`/api/invoices/${id}`)).invoice);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this invoice");
    }
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function act(json: { action: "cancel" | "decline"; reason?: string }) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/invoices/${id}`, { json });
      setReason(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
    } finally {
      setBusy(false);
    }
  }

  /** The link only opens for the two people on the invoice. */
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: "Invoice", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {}
  }

  return (
    <AppShell title="Invoice" back>
      <div className="mx-auto max-w-lg space-y-3">
        {error && <Alert>{error}</Alert>}
        {!invoice ? (
          !error && <PageLoader />
        ) : (
          <>
            <Card className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-ink">{invoice.mine ? `To @${invoice.with}` : `From ${invoice.business ?? `@${invoice.with}`}`}</p>
                  <p className="text-xs text-ink-mute">
                    {!invoice.mine && invoice.business ? `@${invoice.with} · ` : ""}
                    Sent {day(invoice.createdAt)}
                    {invoice.dueDate ? ` · due ${day(invoice.dueDate)}` : ""}
                  </p>
                </div>
                <InvoiceStatusBadge invoice={invoice} />
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {invoice.items.map((item, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 break-words text-ink">
                      {item.name}
                      <span className="text-ink-mute"> · {item.qty} × {invoice.currency ? formatIn(invoice.currency, item.price) : formatUSDC(item.price)}</span>
                    </span>
                    <span className="amount shrink-0 font-semibold text-ink">{invoice.currency ? formatIn(invoice.currency, item.qty * item.price) : formatUSDC(item.qty * item.price)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
                <span className="text-sm font-bold text-ink">Total</span>
                <span className="amount text-2xl font-extrabold text-ink">{invoice.currency ? formatIn(invoice.currency, invoice.localTotal!) : formatUSDC(invoice.total)}</span>
              </div>
              {invoice.currency && invoice.status === "paid" && <p className="text-right text-xs text-ink-soft">Paid as {formatUSDC(invoice.total)}</p>}
              {invoice.currency && invoice.status === "open" && (
                <p className="text-xs text-ink-soft">
                  {invoice.mine ? `About ${formatUSDC(invoice.total)} when last priced. ` : ""}Paid in USDC at the rate on the day.
                </p>
              )}
              {invoice.note && <p className="text-sm text-ink-soft">“{invoice.note}”</p>}
              {invoice.declineReason && <p className="text-sm text-ink-soft">Declined: “{invoice.declineReason}”</p>}
            </Card>

            {invoice.status === "open" && !invoice.mine && (
              <>
                <SafetyNotes known={invoice.known} warnings={invoice.warnings} first="You have never paid them before." />
                <Pay invoice={invoice} onPaid={load} />
                {reason === null ? (
                  <Button variant="secondary" fullWidth disabled={busy} onClick={() => setReason("")}>Decline</Button>
                ) : (
                  <Card className="space-y-2">
                    <Input label="Why? (optional)" placeholder="They will see this" value={reason} maxLength={MAX_INVOICE_NOTE} onChange={(e) => setReason(e.target.value)} />
                    <div className="flex gap-2">
                      <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => setReason(null)}>Keep it</Button>
                      <Button variant="danger" className="flex-1" loading={busy} onClick={() => act({ action: "decline", reason })}>Decline invoice</Button>
                    </div>
                  </Card>
                )}
                <RequestSafety from={{ invoiceId: invoice.id }} username={invoice.with} onBlocked={load} />
              </>
            )}

            {invoice.status === "open" && invoice.mine && (
              <div className="flex gap-2">
                <Button className="flex-1" onClick={share}>{copied ? "Link copied" : "Share link"}</Button>
                <Button variant="secondary" className="flex-1" loading={busy} onClick={() => act({ action: "cancel" })}>Cancel invoice</Button>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
