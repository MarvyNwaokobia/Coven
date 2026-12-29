"use client";

import MainSheet from "@/components/accounts/MainSheet";
import Loader from "@/components/Loader";
import Private, { EyeToggle } from "@/components/Private";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
import { useCurrency, AUTO } from "@/lib/useCurrency";
import { useBalanceHidden } from "@/lib/useBalanceHidden";
import { useBalanceUnit } from "@/lib/useBalanceUnit";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import SearchPicker from "@/components/SearchPicker";
import { currencyOptions } from "@/lib/currencyOptions";
import { NETWORK } from "@/lib/network";
import { FAUCET_URL } from "@/lib/testnet";
import { formatUSDC, formatLocal } from "@/lib/format";
import type { AccountsSummary } from "@/lib/accounts";
import type { Payment, PaymentRequest } from "@/lib/types";

const SAVINGS_ON = NETWORK === "testnet" && Boolean(process.env.NEXT_PUBLIC_SAVINGS_VAULT_CONTRACT);

type Snapshot = HomeSnapshot<
  { usdc: string } | null,
  { code: string; amount: number | null } | null,
  AccountsSummary | null,
  SavingsPosition[]
>;

export default function HomePage() {
  const { user } = useAuth();
  const { currency, ready, preference, setPreference } = useCurrency();
  const [unit, setUnit] = useBalanceUnit();
  const [balance, setBalance] = useState<{ usdc: string } | null>(null);
  const [estimate, setEstimate] = useState<{ code: string; amount: number | null } | null>(null);
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [accounts, setAccounts] = useState<AccountsSummary | null>(null);
  const [sheet, setSheet] = useState<{ id: string; view: "home" | "add" | "take" | AccountOption } | null>(null);
  const [mainSheet, setMainSheet] = useState(false);
  const [selected, setSelected] = useState("all");
  const [savings, setSavings] = useState<SavingsPosition[]>([]);
  const [payFrom, setPayFrom] = useState<Record<string, string>>({});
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
    setEstimate((now) => now ?? last.estimate);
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
      setEstimate(null);
      setAccounts(null);
      setSavings([]);
      setRetryKey((k) => k + 1);
    } else if (balance) {
      writeHome({ userId: user.id, balance, estimate, accounts, savings } satisfies Snapshot);
    }
  }, [user, balance, estimate, accounts, savings]);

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

  // Refetch the estimate when the currency changes; USDC itself is currency-independent.
  useEffect(() => {
    if (!user || !ready) return;
    let stale = false;
    api<{ usdc: string; localEstimate: number | null; localCurrency: string }>(
      `/api/balance?currency=${currency.code}`
    )
      .then((b) => {
        if (stale) return;
        setBalance({ usdc: b.usdc });
        setEstimate({ code: b.localCurrency, amount: b.localEstimate });
      })
      .catch((e) => {
        if (!stale) setLoadError(`Could not load your balance: ${e instanceof Error ? e.message : "request failed"}`);
      });
    return () => {
      stale = true;
    };
  }, [user, ready, currency.code, retryKey]);

  // The balance in the chosen unit. A local amount only shows once the estimate for that currency
  // has arrived, so switching never flashes a number in the previous currency's symbol.
  // Falls back to USDC when there is no rate for the chosen currency.
  const noRate = estimate?.code === currency.code && estimate.amount === null;
  const showLocal = unit === "local" && currency.code !== "USD" && !noRate;
  const localReady = showLocal && estimate?.code === currency.code;
  const unitCode = showLocal ? currency.code : "USDC";
  const saved = savings.reduce((sum, p) => sum + p.balance, 0);
  const walletUsdc = balance ? Number(balance.usdc) : 0;
  const total = walletUsdc + saved;
  // Local units per USDC, taken from the wallet's own estimate.
  const rate = estimate?.amount != null && walletUsdc > 0 ? estimate.amount / walletUsdc : null;
  const balanceText = !balance
    ? null
    : !showLocal
      ? formatUSDC(total)
      : localReady && estimate && rate !== null
        ? formatLocal(total * rate, currency.symbol, 2)
        : localReady && total === 0
          ? formatLocal(0, currency.symbol, 2)
          : null;
  const account = accounts?.available ? accounts.accounts.find((a) => a.id === selected) : undefined;
  // Where the total sits. Accounts only label parts of the wallet, so Main is whatever they leave.
  const assigned = accounts?.available ? accounts.accounts.reduce((sum, a) => sum + a.balance, 0) : 0;
  const inAccounts = Math.min(assigned, walletUsdc);
  const overdrawn = Math.round((assigned - walletUsdc) * 1e6) / 1e6;
  const places: [string, number][] = [
    ...(accounts?.available
      ? ([["Main", walletUsdc - inAccounts], ["In accounts", inAccounts]] as [string, number][])
      : ([["Wallet", walletUsdc]] as [string, number][])),
    ...(SAVINGS_ON ? ([["Locked and goals", saved]] as [string, number][]) : []),
  ];
  const view = account ? account.id : accounts?.available && (selected === "new" || selected === "main") ? selected : "all";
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
          ...(view === "main" ? [{ label: "Move", icon: SwapIcon, onClick: () => setMainSheet(true) }] : []),
        ]),
  ];

  function pickUnit(value: string) {
    if (value === "USDC") {
      setUnit("usdc");
    } else {
      setPreference(value);
      setUnit("local");
    }
  }

  const sheetAccount = accounts?.accounts.find((a) => a.id === sheet?.id);

  /** The account chosen to pay a request from: what was picked, else the card you are on if it covers it. */
  function payFromFor(requestId: string, amount: number): string {
    const id = payFrom[requestId] ?? (accounts?.accounts.some((a) => a.id === selected) ? selected : "");
    return accounts?.accounts.some((a) => a.id === id && a.balance >= amount) ? id : "";
  }

  async function payRequest(id: string, amount: number) {
    const fromAccount = payFromFor(id, amount);
    setPendingId(id);
    setError("");
    try {
      await approveTransfer({ kind: "request", requestId: id });
      const { payment } = await api<{ payment: Payment }>(`/api/payments/${id}/pay`, { json: {} });
      setRequests((rs) => rs.filter((r) => r.id !== id));
      if (fromAccount) {
        await api("/api/accounts/spend", { json: { accountId: fromAccount, paymentId: payment.id } }).catch(() =>
          setError("Paid, but it could not be taken off your account. Move it out on the Accounts page.")
        );
      }
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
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

      <div className="mx-auto max-w-3xl space-y-5 lg:space-y-6">
          <BalanceCarousel
            accounts={accounts?.available ? accounts.accounts : null}
            selected={selected}
            onSelect={select}
            main={balance ? walletUsdc - inAccounts : null}
            total={
          <section aria-label="Everything you have" className="hero relative flex flex-col overflow-hidden rounded-3xl p-5 shadow-e3 lg:p-8">
            <div className="relative">
              <div>
                <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-white/55">
                  Everything you have
                </p>

                <div className="mt-2 flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1">
                  {balanceText ? (
                    <p key={unitCode} className="flex h-12 animate-count-in items-center">
                      <span className="flex items-center text-4xl sm:text-5xl">
                        <Private>
                          <Money text={balanceText} className="tracking-tight" />
                        </Private>
                      </span>
                    </p>
                  ) : (
                    <Loader className="h-12 text-white" />
                  )}

                  {/* The unit doubles as the currency switcher, with a search for the long list. */}
                  <SearchPicker
                    label="Show balance in"
                    searchLabel="Search currency or code"
                    value={unit === "usdc" ? "USDC" : preference}
                    onChange={pickUnit}
                    options={currencyOptions(currency.code)}
                    trigger={
                      <>
                        {unitCode}
                        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </>
                    }
                    triggerClassName="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/10 pl-3 pr-2 text-xs font-bold text-white/85 transition-colors duration-200 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  />
                </div>

                {showLocal && balance && !hidden && total > 0 && (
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
                      <dd className="amount font-bold text-white"><Private>{formatUSDC(value)}</Private></dd>
                    </div>
                  ))}
                </dl>
                {overdrawn > 0 && !hidden && (
                  <p className="mt-1.5 text-xs text-white/60">Your accounts hold {formatUSDC(overdrawn)} more than your wallet</p>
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

          <DailyQuote />

          {view === "new" ? (
            <Link href="/accounts?new=1" className="flex min-h-12 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
              + Create a new account
            </Link>
          ) : (
            <nav key={view} aria-label={account ? `${account.name} actions` : view === "main" ? "Main actions" : "Quick actions"} className={`animate-fade-in grid gap-1 rounded-3xl bg-surface p-1.5 shadow-e1 ${actions.length > 5 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-5"}`}>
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

          {/* Requests waiting on you */}
          {requests.length > 0 && (
            <section id="requests" aria-label="Payment requests">
              <SectionHeading title="Waiting on you" count={requests.length} />
              <ul className="stagger space-y-2.5">
                {requests.map((r, i) => (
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
                        {accounts && accounts.accounts.length > 0 && (
                          <div className="w-full">
                            <PayFrom
                              compact
                              accounts={accounts.accounts}
                              amount={Number(r.amount_usdc)}
                              value={payFromFor(r.id, Number(r.amount_usdc))}
                              onChange={(accountId) => setPayFrom((p) => ({ ...p, [r.id]: accountId }))}
                            />
                          </div>
                        )}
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
                            onClick={() => payRequest(r.id, Number(r.amount_usdc))}
                          >
                            Pay {formatUSDC(r.amount_usdc)}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {account && (
            <PrivacyScope.Provider value={account.id}>
            <section key={account.id} aria-label={`${account.name} activity`} className="animate-fade-in">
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
                      Already put away: <strong className="text-ink"><Private scope="plans">{formatUSDC(saved)}</Private></strong>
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
                            <Private>{formatUSDC(Math.abs(e.amount))}</Private>
                          </span>
                          <span className="block text-[0.6875rem] text-ink-mute">
                            Left <span className="amount"><Private>{formatUSDC(e.after)}</Private></span>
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

          {view === "main" && (
            <Link href="/history" className="animate-fade-in flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <span className="text-sm font-bold text-ink">Money in and out</span>
              <span className="text-xs font-bold text-accent">See history</span>
            </Link>
          )}

          {view === "all" && (
            <>
          {goal && (
            <div className="relative">
            <Link href="/savings" className="block rounded-2xl bg-surface p-4 pr-14 shadow-e1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-bold text-ink">{goal.name}</span>
                <span className="shrink-0 text-xs text-ink-mute">
                  <Private scope="plans">{`${formatUSDC(goal.balance)} of ${formatUSDC(goal.goal!)}`}</Private>
                </span>
              </span>
              <span className="mt-3 block">
                <ProgressBar value={Math.min(100, Math.floor((goal.balance / goal.goal!) * 100))} label={`${goal.name} progress`} />
              </span>
              <span className="mt-2 block text-xs text-ink-mute">
                {goal.balance >= goal.goal! ? "Goal reached. Well done." : plansHidden ? "Keep going." : `${formatUSDC(goal.goal! - goal.balance)} to go`}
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
            </>
          )}

      </div>

      {mainSheet && accounts && <MainSheet summary={accounts} onClose={() => setMainSheet(false)} onDone={loadAccounts} />}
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
