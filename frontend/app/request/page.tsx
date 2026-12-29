"use client";

import PersonAvatar from "@/components/PersonAvatar";
import { AmountPad } from "@/components/NumberPad";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import UserSearch from "@/components/UserSearch";
import { Button, Input, Card, AmountInput, Alert } from "@/components/ui";
import { MailIcon, RequestIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import { useAccountName } from "@/lib/useAccountName";
import { formatUSDC } from "@/lib/format";

function RequestFlow() {
  const router = useRouter();
  const { user } = useAuth();
  const intoAccountId = useSearchParams().get("account");
  const intoName = useAccountName(user?.id, intoAccountId);
  const [payer, setPayer] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const amt = parseFloat(amount) || 0;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await api("/api/payments/request", {
        json: { toUsername: payer, amountUsdc: amt, note, intoAccountId },
      });
      setSent(true);
      setTimeout(() => router.replace("/home"), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AppShell title="Request sent" back>
        <div className="mx-auto max-w-lg">
          <Card className="animate-scale-in space-y-3 px-6 py-12 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
              <MailIcon className="h-6 w-6" />
            </span>
            <p className="text-lg font-bold text-ink">
              Request sent to @{payer}
            </p>
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-ink-soft">
              They'll get a notification and can settle it in one tap. You'll see
              it land in your activity.
            </p>
            <p className="amount pt-2 text-2xl font-extrabold text-ink">{formatUSDC(amt)}</p>
          </Card>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Request payment" back flow onBack={payer ? () => setPayer(null) : undefined}>
      <div className="mx-auto max-w-lg">
        {!payer && (
          // One small switch: an invoice is the other way of asking for money.
          <div className="mb-4 flex rounded-full bg-surface p-1 text-sm font-bold shadow-e1">
            <span aria-current="page" className="flex min-h-9 flex-1 items-center justify-center rounded-full bg-accent-soft text-accent">Request</span>
            <Link href="/invoices" className="flex min-h-9 flex-1 items-center justify-center rounded-full text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              Invoice
            </Link>
          </div>
        )}
        {intoName && <p className="mb-4 text-sm text-ink-soft">When it is paid, the money goes into <strong className="text-ink">{intoName}</strong>.</p>}
        {!payer ? (
          <UserSearch
            label="Who owes you?"
            placeholder="Search @username or phone"
            onSelect={(u) => setPayer(u.username)}
          />
        ) : (
          <div className="space-y-3">
            <Card className="flex items-center gap-3 py-2">
              <PersonAvatar username={payer} size={36} />
              <p className="min-w-0 flex-1 truncate font-bold text-ink">@{payer}</p>
              <Button variant="ghost" size="sm" onClick={() => setPayer(null)}>
                Change
              </Button>
            </Card>

            <AmountInput value={amount} onChange={setAmount} autoFocus />

            <Input
              label="What's it for?"
              placeholder="Dinner last night"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
            />

            {error && <Alert>{error}</Alert>}

            <AmountPad value={amount} onChange={setAmount}>
              <Button
                fullWidth
                size="lg"
                icon={<RequestIcon className="h-4 w-4" />}
                onClick={submit}
                loading={busy}
                disabled={!amt}
              >
                {busy ? "Sending…" : amt ? `Request ${formatUSDC(amt)}` : "Enter an amount"}
              </Button>
            </AmountPad>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function RequestPage() {
  return (
    <Suspense>
      <RequestFlow />
    </Suspense>
  );
}
