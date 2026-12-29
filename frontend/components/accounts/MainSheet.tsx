"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import { FormEvent, useState } from "react";
import Link from "next/link";
import Sheet, { Chip } from "@/components/Sheet";
import AccountPicker from "@/components/accounts/AccountPicker";
import Private, { EyeToggle } from "@/components/Private";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import type { AccountsSummary } from "@/lib/accounts";

const LINK =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface text-sm font-semibold text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/**
 * Main is whatever the accounts leave in the wallet. It cannot be renamed or deleted, but money can
 * be moved in and out of it and paid from it like any account.
 */
export default function MainSheet({
  summary,
  onClose,
  onDone,
}: {
  summary: AccountsSummary;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const money = useDisplayMoney();
  const free = Math.max(0, summary.unassigned);
  const [view, setView] = useState<"home" | "add" | "take">("home");
  const [other, setOther] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const account = summary.accounts.find((a) => a.id === other);
  const limit = view === "add" ? (account?.balance ?? 0) : free;
  const [hidden] = useBalanceHidden(view === "add" ? other || "main" : "main");
  const tooMuch = Number(amount) > limit;

  // What has moved between Main and the accounts, seen from Main's side.
  const moves = summary.accounts
    .flatMap((a) => a.recent.filter((e) => e.type === "add" || e.type === "take").map((e) => ({ ...e, account: a.name })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);

  function go(next: "home" | "add" | "take") {
    setView(next);
    setAmount("");
    setError("");
    setOther((next === "add" ? summary.accounts.find((a) => a.balance > 0) : summary.accounts[0])?.id ?? "");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!other) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/accounts/money", {
        json: view === "add" ? { fromId: other, amountUsdc: amount } : { toId: other, amountUsdc: amount },
      });
      await onDone();
      go("home");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet label="Main" busy={busy} onClose={onClose}>
      <PrivacyScope.Provider value="main">
        <form onSubmit={submit} className="space-y-5 p-5">
          <div className="relative pr-10">
            <EyeToggle className="absolute -right-2 -top-2 text-ink" />
            <h2 className="text-sm font-bold text-ink-soft">Main</h2>
            <p className="amount flex h-10 items-center text-3xl font-extrabold text-ink">
              <Private>{money.format(free)}</Private>
            </p>
            <p className="mt-1 text-xs text-ink-mute">Money that is not in any account</p>
          </div>

          {view === "home" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" onClick={() => go("add")}>Add money</Button>
                <Button type="button" variant="secondary" disabled={free <= 0} onClick={() => go("take")}>Move out</Button>
                <Link href="/send" className={LINK}>Pay someone</Link>
                <Link href="/receive" className={LINK}>Receive</Link>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-mute">Moves to and from accounts</h3>
                {moves.length === 0 ? (
                  <p className="text-sm text-ink-soft">Nothing yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {moves.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="text-ink-soft">
                          {m.type === "add" ? "To" : "From"} {m.account}
                          <span className="text-ink-mute"> · {new Date(m.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                        </span>
                        <span className={`amount font-bold ${m.type === "take" ? "text-pos" : "text-ink"}`}>
                          {m.type === "take" ? "+" : "−"}
                          <Private>{money.format(Math.abs(m.amount))}</Private>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/history" className="mt-3 block text-center text-sm font-bold text-accent">See all payments in History</Link>
              </div>

              <Button type="button" variant="secondary" fullWidth onClick={onClose}>Close</Button>
            </>
          ) : (
            <>
              <AccountPicker
                label={view === "add" ? "Take it from" : "Move it to"}
                value={other}
                onChange={setOther}
                options={summary.accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance, disabled: view === "add" && a.balance <= 0 }))}
              />
              <div className="space-y-2">
                <Input
                  label="How much?"
                  prefix="$"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  required
                  error={tooMuch ? "That is more than is available" : undefined}
                  hint={hidden ? "Balance hidden" : `${view === "add" ? `In ${account?.name ?? "the account"}` : "In Main"}: ${formatUSDC(limit)}`}
                />
                <div className="flex flex-wrap gap-2">
                  {[1, 5, 10, 50].filter((q) => q <= limit).map((q) => (
                    <Chip key={q} on={amount === String(q)} onClick={() => setAmount(String(q))}>${q}</Chip>
                  ))}
                  {limit > 0 && <Chip on={amount === String(limit)} onClick={() => setAmount(String(limit))}>All</Chip>}
                </div>
              </div>
              {error && <Alert>{error}</Alert>}
              <div className="flex gap-2">
                <Button type="button" variant="secondary" disabled={busy} onClick={() => go("home")}>Back</Button>
                <Button type="submit" fullWidth loading={busy} disabled={tooMuch || !other}>
                  {view === "add" ? "Add money" : "Move"}
                </Button>
              </div>
            </>
          )}
        </form>
      </PrivacyScope.Provider>
    </Sheet>
  );
}
