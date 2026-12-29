"use client";

import { useDisplayMoney } from "@/lib/useDisplayMoney";
import CurrencySwitch from "@/components/CurrencySwitch";
import Loader from "@/components/Loader";
import Private, { EyeToggle } from "@/components/Private";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import MonthCard from "@/components/MonthCard";
import OwedCard from "@/components/OwedCard";
import RequestSafety from "@/components/RequestSafety";
import SafetyNotes from "@/components/SafetyNotes";
import CircleInvites from "@/components/CircleInvites";
import ScheduledDue from "@/components/ScheduledDue";
import PaymentSteps from "@/components/PaymentSteps";
import PaidFor, { chosenCategory, saveCategory } from "@/components/PaidFor";
import SalesCard from "@/components/SalesCard";
import AppShell from "@/components/AppShell";
import AccountOptions, { type AccountOption } from "@/components/accounts/AccountOptions";
import BalanceCarousel from "@/components/accounts/BalanceCarousel";
import Money from "@/components/Money";
import { AccountSheet } from "@/components/accounts/AccountSheets";
import PayFrom from "@/components/accounts/PayFrom";
import { ENTRY_LABELS, isSavingsAccount } from "@/lib/accounts";
import type { SavingsPosition } from "@/lib/savings";
import { clearHome, readHome, writeHome, type HomeSnapshot } from "@/lib/homeCache";
import { PrivacyScope } from "@/lib/useBalanceHidden";
import { useBeforePaint } from "@/lib/useCached";
import InstallBanner from "@/components/InstallBanner";
import DailyQuote from "@/components/DailyQuote";
import {
  Card,
  Avatar,
  Input,
  Button,
  ProgressBar,
  SectionHeading,
  Alert,
} from "@/components/ui";
import {
  SendIcon,
  RequestIcon,
  ReceiveIcon,
  CashoutIcon,
  ScanIcon,
  ChevronRightIcon,
  LockIcon,
  TargetIcon,
  PlusIcon,
  SwapIcon,
} from "@/components/Icons";
import { api } from "@/lib/api-client";
import { approveTransfer } from "@/lib/circle/pay";
import { useAuth } from "@/lib/useAuth";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import { NETWORK, SAVINGS_ON } from "@/lib/network";
import { FAUCET_URL } from "@/lib/testnet";
import { formatUSDC } from "@/lib/format";
import type { AccountsSummary } from "@/lib/accounts";
import type { Payment, PaymentRequest } from "@/lib/types";


type Snapshot = HomeSnapshot<
  { usdc: string } | null,
  AccountsSummary | null,
  SavingsPosition[]
>;

export default function HomePage() {
  const { user } = useAuth();
  const money = useDisplayMoney();
  const [balance, setBalance] = useState<{ usdc: string } | null>(null);
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [accounts, setAccounts] = useState<AccountsSummary | null>(null);
  const [sheet, setSheet] = useState<{ id: string; view: "home" | "add" | "take" | AccountOption } | null>(null);
  const [selected, setSelected] = useState("all");
  const [savings, setSavings] = useState<SavingsPosition[]>([]);
  const [stage, setStage] = useState<"pin" | "confirming" | null>(null);
  const [payFrom, setPayFrom] = useState<Record<string, string>>({});
  // What you chose to pay on a request, when it is not what was asked.
  const [paying, setPaying] = useState<Record<string, string>>({});
  // Requests from people new to you that you have said you know.
  const [trusted, setTrusted] = useState<Record<string, boolean>>({});
  const [paidFor, setPaidFor] = useState<Record<string, string | null>>({});
  const [hidden] = useBalanceHidden("main");
  const [plansHidden] = useBalanceHidden("plans");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  // Draw what was here last time straight away; fresh figures replace it as they arrive.
  useBeforePaint(() => {
    const last = readHome<Snapshot>();
    if (!last) return;
    setBalance((now) => now ?? last.balance);
    setAccounts((now) => now ?? last.accounts);
    setSavings((now) => (now.length ? now : last.savings));
  }, []);
  useEffect(() => {
    if (!user) return;
    const last = readHome<Snapshot>();
    // Someone else signed in on this device: drop what was drawn for the previous person.
    if (last && last.userId !== user.id) {
      clearHome();
      setBalance(null);
      setAccounts(null);
      setSavings([]);
      setRetryKey((k) => k + 1);
    } else if (balance) {
      writeHome({ userId: user.id, balance, accounts, savings } satisfies Snapshot);
    }
  }, [user, balance, accounts, savings]);

  const loadRequests = useCallback(async () => {
    try {
      setRequests((await api<{ requests: PaymentRequest[] }>("/api/payments/request")).requests);
    } catch (e) {
      setLoadError(`Could not load your requests: ${e instanceof Error ? e.message : "request failed"}`);
    }
  }, []);

  // Also records deposits from outside and splits them into accounts.
  const loadAccounts = useCallback(async () => {
    // Accounts are an extra: the rest of Home works without them.
    await api<AccountsSummary>("/api/accounts").then(setAccounts).catch(() => {});
  }, []);

  const loadSavings = useCallback(async () => {
    if (!SAVINGS_ON) return;
    await api<{ positions?: SavingsPosition[] }>("/api/savings").then((r) => setSavings(r.positions ?? [])).catch(() => {});
  }, []);

  const refresh = useCallback(() => {
    loadRequests();
    loadAccounts();
    loadSavings();
    setRetryKey((k) => k + 1);
  }, [loadRequests, loadAccounts, loadSavings]);

  const retry = () => {
    setLoadError("");
    refresh();
  };

  useEffect(() => {
    if (!user) return;
    loadRequests();
    loadAccounts();
    loadSavings();
  }, [user, loadRequests, loadAccounts, loadSavings]);

  // Coming back from Send or Request returns to the card you were on.
  useEffect(() => {
    try {
      setSelected(sessionStorage.getItem("coven.balance") ?? "all");
    } catch {}
  }, []);
  const select = useCallback((key: string) => {
    setSelected(key);
    try {
      sessionStorage.setItem("coven.balance", key);
    } catch {}
  }, []);

  // A new request or payment shows up without reloading, including on return to the app.
  useActivityRealtime(user?.id, refresh);
  useEffect(() => {
    const onShow = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    let stale = false;
    api<{ usdc: string }>("/api/balance")
      .then((b) => {
        if (!stale) setBalance({ usdc: b.usdc });
      })
      .catch((e) => {
        if (!stale) setLoadError(`Could not load your balance: ${e instanceof Error ? e.message : "request failed"}`);
      });
    return () => {
      stale = true;
    };
  }, [user, retryKey]);

  const saved = savings.reduce((sum, p) => sum + p.balance, 0);
  const walletUsdc = balance ? Number(balance.usdc) : 0;
  const total = walletUsdc + saved;
  const balanceText = balance ? money.format(total) : null;
  const account = accounts?.available ? accounts.accounts.find((a) => a.id === selected) : undefined;
  // Where the total sits. Accounts only label parts of the wallet; the rest is free to spend.
  const assigned = accounts?.available ? accounts.accounts.reduce((sum, a) => sum + a.balance, 0) : 0;
  const inAccounts = Math.min(assigned, walletUsdc);
  const overdrawn = Math.round((assigned - walletUsdc) * 1e6) / 1e6;
  const places: [string, number][] = [
    ...(accounts?.available
      ? ([["Free to spend", walletUsdc - inAccounts], ["In accounts", inAccounts]] as [string, number][])
      : ([["Wallet", walletUsdc]] as [string, number][])),
    ...(SAVINGS_ON ? ([["Locked and goals", saved]] as [string, number][]) : []),
  ];
  const view = account ? account.id : accounts?.available && selected === "new" ? "new" : "all";
  const goal = savings.find((p) => p.kind === "target" && p.goal);
  const from = account ? `?account=${account.id}` : "";

  const actions: { label: string; icon: typeof SendIcon; href?: string; onClick?: () => void; off?: boolean }[] = [
    { label: "Send", href: `/send${from}`, icon: SendIcon },
    { label: "Request", href: `/request${from}`, icon: RequestIcon },
    { label: "Receive", href: `/receive${from}`, icon: ReceiveIcon },
    { label: "Scan", href: `/scan${from}`, icon: ScanIcon },
    ...(account
      ? [
          { label: "Add money", icon: PlusIcon, onClick: () => setSheet({ id: account.id, view: "add" }) },
          { label: "Move", icon: SwapIcon, onClick: () => setSheet({ id: account.id, view: "take" }), off: account.balance <= 0 },
        ]
      : [
          { label: "Cash out", href: "/cashout", icon: CashoutIcon },
        ]),
  ];

  const sheetAccount = accounts?.accounts.find((a) => a.id === sheet?.id);

  /** The account chosen to pay a request from: what was picked, else the card you are on if it covers it. */
  function payFromFor(requestId: string, amount: number): string {
    const id = payFrom[requestId] ?? (accounts?.accounts.some((a) => a.id === selected) ? selected : "");
    return accounts?.accounts.some((a) => a.id === id && a.balance >= amount) ? id : "";
  }

  async function payRequest(id: string, amount: number) {
    const fromAccount = payFromFor(id, amount);
    setPendingId(id);
    setStage("pin");
    setError("");
    try {
      await approveTransfer({ kind: "request", requestId: id, amountUsdc: amount });
      setStage("confirming");
      const { payment } = await api<{ payment: Payment }>(`/api/payments/${id}/pay`, { json: { amountUsdc: amount } });
      await saveCategory(payment.id, chosenCategory(paidFor[id], requests.find((r) => r.id === id)?.note));
      // Paying part of it leaves the rest waiting here.
      setRequests((rs) => rs.flatMap((r) => (r.id !== id ? [r] : Number(r.amount_usdc) - amount < 0.01 ? [] : [{ ...r, amount_usdc: Number(r.amount_usdc) - amount }])));
      setPaying(({ [id]: _done, ...rest }) => rest);
      if (fromAccount) {
        await api("/api/accounts/spend", { json: { accountId: fromAccount, paymentId: payment.id } }).catch(() =>
          setError("Paid, but it could not be taken off your account. Move it out on the Accounts page.")
        );
      }
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setStage(null);
      setPendingId(null);
    }
  }

  async function rejectRequest(id: string) {
    setPendingId(id);
    setError("");
    try {
      await api(`/api/payments/${id}/reject`, { json: {} });
      setRequests((rs) => rs.filter((r) => r.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not decline request");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <AppShell
      wide
      title={user ? `Hey, @${user.username}` : "Home"}
      subtitle="Your money, your circles"
    >
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {loadError && (
        <div className="mb-4 space-y-2">
          <Alert>{loadError}</Alert>
          <button
            type="button"
            onClick={retry}
            className="inline-flex h-9 items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink transition-colors duration-200 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Try again
          </button>
        </div>
      )}

      <div className="mb-5 empty:hidden lg:mb-6">
        <InstallBanner />
      </div>

      {/* One column on a phone, in the order numbered; two side by side on a wide screen. */}
      <div className="mx-auto flex max-w-3xl flex-col gap-5 lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <div className="order-1 min-w-0">
          <BalanceCarousel
            accounts={accounts?.available ? accounts.accounts : null}
            selected={selected}
            onSelect={select}
            total={
          <section aria-label="Everything you have" className="hero relative flex flex-col overflow-hidden rounded-3xl p-5 shadow-e3 lg:p-8">
            <div className="relative">
              <div>
                <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white/55 pr-20">
                  Main · everything you have
                </p>

                <div className="mt-2 flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1">
                  {balanceText ? (
                    <p key={money.code} className="flex h-12 animate-count-in items-center">
                      <span className="flex items-center text-4xl sm:text-5xl">
                        <Private>
                          <Money text={balanceText} className="tracking-tight" />
                        </Private>
                      </span>
                    </p>
                  ) : (
                    <Loader className="h-12 text-white" />
                  )}

                  <CurrencySwitch />
                </div>

                {money.local && balance && !hidden && total > 0 && (
                  <p className="tnum mt-2 text-xs font-medium text-white/55">Estimate from {formatUSDC(total)} USDC</p>
                )}
              </div>

              <EyeToggle className="absolute -right-1 -top-3" />
            </div>

            {balance && (
              <div className="relative mt-auto pt-4">
                {/* These lines add up to the figure above. */}
                <dl className="space-y-1 border-t border-white/10 pt-3 text-xs">
                  {places.map(([name, value]) => (
                    <div key={name} className="flex justify-between gap-4">
                      <dt className="text-white/70">{name}</dt>
                      <dd className="amount font-bold text-white"><Private>{money.format(value)}</Private></dd>
                    </div>
                  ))}
                </dl>
                {overdrawn > 0 && !hidden && (
                  <p className="mt-1.5 text-xs text-white/60">Your accounts hold {money.format(overdrawn)} more than your wallet</p>
                )}
              </div>
            )}

            {NETWORK === "testnet" && balance && walletUsdc === 0 && (
              <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="hero-btn relative mt-3 inline-flex min-h-9 items-center self-start rounded-full px-3.5 text-xs font-bold">
                Get test USDC <span aria-hidden="true" className="ml-1">↗</span>
              </a>
            )}
          </section>
            }
          />
          </div>

          <div className="order-2 empty:hidden">
            <DailyQuote />
          </div>

          <div className="order-3">
          {view === "new" ? (
            <Link href="/accounts?new=1" className="flex min-h-12 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
              + Create a new account
            </Link>
          ) : (
            <nav key={view} aria-label={account ? `${account.name} actions` : "Quick actions"} className={`animate-fade-in grid gap-1 rounded-3xl bg-surface p-1.5 shadow-e1 ${actions.length > 5 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-5"}`}>
              {actions.map((a, i) => {
                const style = `flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl text-[0.6875rem] font-bold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  i === 0 ? "bg-accent text-white" : "text-ink hover:bg-surface-2"
                }`;
                const inside = (
                  <>
                    <a.icon className="h-5 w-5" />
                    {a.label}
                  </>
                );
                return a.href ? (
                  <Link key={a.label} href={a.href} className={style}>
                    {inside}
                  </Link>
                ) : (
                  <button key={a.label} type="button" onClick={a.onClick} disabled={a.off} className={style}>
                    {inside}
                  </button>
                );
              })}
            </nav>
          )}
          </div>

          {view === "all" && (
            <div className="order-3 empty:hidden">
              <OwedCard userId={user?.id} changed={requests.length} />
            </div>
          )}
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
          <div className="order-4 empty:hidden">
            <CircleInvites userId={user?.id} />
          </div>

          {/* Requests waiting on you */}
          {requests.length > 0 && (
            <section id="requests" aria-label="Payment requests" className="order-4">
              <SectionHeading title="Waiting on you" count={requests.length} />
              <ul className="stagger space-y-2.5">
                {requests.map((r, i) => {
                  const typed = paying[r.id] ?? String(Number(r.amount_usdc));
                  const pay = Number(typed) || 0;
                  const difference = Math.round((pay - Number(r.amount_usdc)) * 100) / 100;
                  if (r.known === false && !trusted[r.id]) {
                    return (
                      <li key={r.id}>
                        <Card className="space-y-3 border-warn-line">
                          <div className="flex items-center gap-3">
                            <Avatar username={r.from_user?.username ?? "?"} avatarUrl={r.from_user?.avatar_url} />
                            <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
                              <span className="font-bold">@{r.from_user?.username}</span>, who you have never paid, asks for{" "}
                              <span className="amount font-bold">{formatUSDC(r.amount_usdc)}</span>
                              {r.note && <span className="block truncate text-xs font-normal text-ink-soft">“{r.note}”</span>}
                            </p>
                          </div>
                          <SafetyNotes known={r.known} warnings={r.warnings} first="Only continue if you know who this is." />
                          <div className="grid grid-cols-2 gap-2">
                            <Button variant="secondary" size="md" loading={pendingId === r.id} onClick={() => rejectRequest(r.id)}>
                              Decline
                            </Button>
                            <Button size="md" onClick={() => setTrusted((t) => ({ ...t, [r.id]: true }))}>
                              I know them
                            </Button>
                          </div>
                          <RequestSafety from={{ requestId: r.id }} username={r.from_user?.username ?? "them"} onBlocked={loadRequests} />
                        </Card>
                      </li>
                    );
                  }
                  return (
                  <li key={r.id} style={{ ["--i" as string]: i }}>
                    <Card className="border-warn-line bg-warn-soft/40">
                      <div className="flex flex-wrap items-center gap-3">
                        <Avatar
                          username={r.from_user?.username ?? "?"}
                          avatarUrl={r.from_user?.avatar_url}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-ink">
                            <span className="font-bold">@{r.from_user?.username}</span> requests{" "}
                            <span className="amount font-bold">{formatUSDC(r.amount_usdc)}</span>
                          </p>
                          {r.note && (
                            <p className="truncate text-xs text-ink-soft">“{r.note}”</p>
                          )}
                        </div>
                        <div className="w-full">
                          <Input
                            label="How much are you paying?"
                            prefix="$"
                            inputMode="decimal"
                            value={typed}
                            disabled={pendingId === r.id}
                            onChange={(e) => setPaying((now) => ({ ...now, [r.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
                            hint={difference < 0 && pay > 0 ? `${formatUSDC(-difference)} will still be owed` : difference > 0 ? `${formatUSDC(difference)} more than asked` : undefined}
                          />
                        </div>
                        {accounts && accounts.accounts.length > 0 && (
                          <div className="w-full">
                            <PayFrom
                              compact
                              accounts={accounts.accounts}
                              amount={pay}
                              value={payFromFor(r.id, pay)}
                              onChange={(accountId) => setPayFrom((p) => ({ ...p, [r.id]: accountId }))}
                            />
                          </div>
                        )}
                        {pendingId === r.id && stage && <div className="w-full"><PaymentSteps confirming={stage === "confirming"} /></div>}
                        <PaidFor value={chosenCategory(paidFor[r.id], r.note)} onChange={(c) => setPaidFor((now) => ({ ...now, [r.id]: c }))} />
                        <SafetyNotes known={r.known} warnings={r.warnings} first="First request from them" />
                        <RequestSafety from={{ requestId: r.id }} username={r.from_user?.username ?? "them"} onBlocked={loadRequests} />
                        <div className="flex w-full gap-2 sm:w-auto">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="flex-1 sm:flex-none"
                            disabled={pendingId === r.id}
                            onClick={() => rejectRequest(r.id)}
                          >
                            Decline
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 sm:flex-none"
                            loading={pendingId === r.id}
                            disabled={!(pay > 0)}
                            onClick={() => payRequest(r.id, pay)}
                          >
                            {pay > 0 ? `Pay ${formatUSDC(pay)}` : "Enter an amount"}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </li>
                  );
                })}
              </ul>
            </section>
          )}

          {account && (
            <PrivacyScope.Provider value={account.id}>
            <section key={account.id} aria-label={`${account.name} activity`} className="animate-fade-in order-5">
              {SAVINGS_ON && isSavingsAccount(account) && (
                <div className="mb-5 grid grid-cols-2 gap-3">
                  {[
                    { href: "/savings?new=lock", title: "Lock money", detail: "Until a date you pick", icon: LockIcon },
                    { href: "/savings?new=target", title: "Set a goal", detail: "Save toward something", icon: TargetIcon },
                  ].map((o) => (
                    <Link key={o.href} href={o.href} className="rounded-2xl bg-surface p-4 shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                      <o.icon className="h-5 w-5 text-accent" />
                      <span className="mt-2 block text-sm font-bold text-ink">{o.title}</span>
                      <span className="block text-xs text-ink-mute">{o.detail}</span>
                    </Link>
                  ))}
                  <Link href="/savings" className="col-span-2 flex items-center justify-between gap-3 text-xs text-ink-soft">
                    <span>
                      Already put away: <strong className="text-ink"><Private scope="plans">{money.format(saved)}</Private></strong>
                    </span>
                    <span className="font-bold text-accent">See them</span>
                  </Link>
                </div>
              )}

              <SectionHeading title={`In ${account.name}`} />
              <div className="rounded-2xl bg-surface px-4 shadow-e1">
                {account.recent.length === 0 ? (
                  <p className="py-6 text-center text-sm text-ink-soft">Nothing yet. Add money to start {account.name}.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {account.recent.map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <span className="font-semibold text-ink">
                          {ENTRY_LABELS[e.type]}
                          <span className="block text-xs font-normal text-ink-mute">
                            {new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                          </span>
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
              <div className="mt-4">
                <AccountOptions account={account} onPick={(view) => setSheet({ id: account.id, view })} />
              </div>
            </section>
            </PrivacyScope.Provider>
          )}

          {view === "all" && (
            <div className="order-5 space-y-5">
          <SalesCard userId={user?.id} />
          <ScheduledDue />
          <MonthCard userId={user?.id} />
          {goal && (
            <div className="relative">
            <Link href="/savings" className="block rounded-2xl bg-surface p-4 pr-24 shadow-e1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-bold text-ink">{goal.name}</span>
                <span className="shrink-0 text-xs text-ink-mute">
                  <Private scope="plans">{`${money.format(goal.balance)} of ${money.format(goal.goal!)}`}</Private>
                </span>
              </span>
              <span className="mt-3 block">
                <ProgressBar value={Math.min(100, Math.floor((goal.balance / goal.goal!) * 100))} label={`${goal.name} progress`} />
              </span>
              <span className="mt-2 block text-xs text-ink-mute">
                {goal.balance >= goal.goal! ? "Goal reached. Well done." : plansHidden ? "Keep going." : `${money.format(goal.goal! - goal.balance)} to go`}
              </span>
            </Link>
            <EyeToggle scope="plans" className="absolute right-2 top-1 text-ink" />
            </div>
          )}

          {SAVINGS_ON && (
            <Link href="/savings" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <Card interactive>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                    <LockIcon className="h-4.5 w-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">Locks and goals</span>
                    <span className="block text-xs text-ink-mute">Money you have put away</span>
                  </span>
                  <ChevronRightIcon className="h-4 w-4 text-ink-mute" />
                </div>
              </Card>
            </Link>
          )}
            </div>
          )}
        </div>
      </div>

      {sheet && sheetAccount && accounts && (
        <AccountSheet
          key={`${sheet.id}-${sheet.view}`}
          account={sheetAccount}
          summary={accounts}
          initialView={sheet.view}
          onClose={() => setSheet(null)}
          onDone={loadAccounts}
        />
      )}
    </AppShell>
  );
}
