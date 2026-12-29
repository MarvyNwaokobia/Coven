"use client";

import Link from "next/link";
import { useDisplayMoney } from "@/lib/useDisplayMoney";
import CurrencySwitch from "@/components/CurrencySwitch";
import Loader from "@/components/Loader";
import { PrivacyScope, useBalanceHidden } from "@/lib/useBalanceHidden";
import Private, { EyeToggle } from "@/components/Private";
import { ReactNode } from "react";
import { Button, Card, ProgressBar, SectionHeading } from "@/components/ui";
import { LockIcon, TargetIcon } from "@/components/Icons";
import { BREAK_PENALTY_PERCENT, DEMO_RATES, type SavingsPosition } from "@/lib/savings";
import { FAUCET_URL } from "@/lib/testnet";
import type { Panel } from "./types";

const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function timeLeft(seconds: number): string {
  const left = Math.max(0, seconds - Date.now() / 1000);
  if (left < 3600) return `${Math.max(1, Math.ceil(left / 60))} min left`;
  if (left < 86400) return `${Math.ceil(left / 3600)} hours left`;
  const days = Math.ceil(left / 86400);
  return `${days} ${days === 1 ? "day" : "days"} left`;
}

const sum = (list: SavingsPosition[]) => list.reduce((total, p) => total + p.balance, 0);

/** One of the ways to save. */
function TypeCard({
  icon,
  title,
  what,
  goodFor,
  rate,
  saved,
  children,
}: {
  icon: ReactNode;
  title: string;
  what: string;
  goodFor: string;
  rate: string;
  saved: number;
  children: ReactNode;
}) {
  const money = useDisplayMoney();
  return (
    <Card as="article" className="flex flex-col">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">{icon}</span>
        <h3 className="text-base font-extrabold text-ink">{title}</h3>
      </div>
      <p className="mt-3 text-sm font-semibold text-ink">{what}</p>
      <p className="mt-1 text-xs text-ink-mute">{goodFor}</p>
      <div className="mt-auto pt-4">
        <p className="amount text-2xl font-extrabold text-ink"><Private>{money.format(saved)}</Private></p>
        <p className="text-xs text-ink-mute">{rate}</p>
        <div className="mt-3 flex gap-2">{children}</div>
      </div>
    </Card>
  );
}

function PlanCard({ p, busy, open, auto }: { p: SavingsPosition; busy: boolean; open: (panel: Panel) => void; auto: boolean }) {
  const [hidden] = useBalanceHidden();
  const money = useDisplayMoney();
  const lock = p.kind === "lock";
  const percent = p.goal ? Math.min(100, Math.floor((p.balance / p.goal) * 100)) : 0;
  // A lock that has opened takes no more money.
  const takesMore = !lock || p.locked;
  return (
    <Card as="article" className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-accent-line bg-accent-soft px-2 py-0.5 text-[0.6875rem] font-bold text-accent">
            {lock ? <LockIcon className="h-3 w-3" /> : <TargetIcon className="h-3 w-3" />}
            {lock ? "Lock" : "Target"}
          </span>
          <p className="truncate text-sm font-bold text-ink">{p.name}</p>
          <p className="text-xs text-ink-mute">
            {!lock ? `Goal date ${day(p.date!)}` : p.locked ? `Opens ${day(p.date!)} · ${timeLeft(p.date!)}` : "Ready to take out, no fee"}
          </p>
        </div>
        <p className="amount shrink-0 text-lg font-extrabold text-ink"><Private>{money.format(p.balance)}</Private></p>
      </div>

      {p.goal !== null && (
        <div className="mt-3 space-y-1">
          <ProgressBar value={percent} tone={percent >= 100 ? "pos" : "accent"} label={`${p.name} progress`} />
          <p className="text-xs text-ink-mute">
            {percent >= 100 ? "Goal reached" : hidden ? "Amounts hidden" : `${percent}% of ${money.format(p.goal)} · ${money.format(p.goal - p.balance)} to go`}
          </p>
        </div>
      )}

      {takesMore && p.autoSave && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5">
          <p className="text-xs text-ink-soft">
            <span className="block font-bold text-ink">
              Auto-save {hidden ? "" : money.format(p.autoSave.amount)} {p.autoSave.every}
            </span>
            {p.autoSave.paused ? "Paused · " : ""}{p.autoSave.turnsLeft} more to go ·{" "}
            <Link href="/plans" className="font-bold text-accent">Manage</Link>
          </p>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => open({ type: "stop-auto", position: p })}>
            Stop
          </Button>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {takesMore && (
          <Button size="sm" disabled={busy} onClick={() => open({ type: "deposit", position: p })}>
            Add money
          </Button>
        )}
        {auto && takesMore && !p.autoSave && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => open({ type: "auto", position: p })}>
            Auto-save
          </Button>
        )}
        {!p.locked && p.balance > 0 && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => open({ type: "withdraw", position: p })}>
            Take out
          </Button>
        )}
        {p.locked && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => open({ type: "break", position: p })}>
            Open early ({BREAK_PENALTY_PERCENT}% fee)
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function SavingsView({
  positions,
  wallet,
  savingsBalance,
  savingsId,
  busy,
  open,
  autoSaveOn,
}: {
  autoSaveOn: boolean;
  positions: SavingsPosition[];
  wallet: number | null;
  /** What the Savings account holds; null when accounts are unavailable. */
  savingsBalance: number | null;
  savingsId: string | null;
  busy: boolean;
  open: (panel: Panel) => void;
}) {
  const money = useDisplayMoney();
  const locks = positions.filter((p) => p.kind === "lock");
  const targets = positions.filter((p) => p.kind === "target");
  // Flex is an account now; anything left in the old Flex savings is handled on the Accounts page.
  const total = sum([...locks, ...targets]);

  return (
    <PrivacyScope.Provider value="plans">
    <div className="space-y-6">
      <section aria-label="Your money" className="hero rounded-2xl p-6 shadow-e3">
        <div className="mb-3 flex justify-end">
          <CurrencySwitch />
        </div>
        {/* Side by side only where there is room: a converted balance can be long. */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex min-h-9 items-center justify-between gap-1">
              <p className="text-xs font-semibold text-white/60">Locked and in goals</p>
              <EyeToggle />
            </div>
            <p className="amount mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl"><Private>{money.format(total)}</Private></p>
          </div>
          <div className="border-t border-white/15 pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
            <div className="flex min-h-9 items-center justify-between gap-1">
              <p className="text-xs font-semibold text-white/60">{savingsBalance === null ? "In your wallet" : "In Savings, ready to use"}</p>
              <EyeToggle scope={savingsId ?? "main"} />
            </div>
            <p className="amount mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{(savingsBalance ?? wallet) === null ? <Loader variant="row" /> : <Private scope={savingsId ?? "main"}>{money.format((savingsBalance ?? wallet)!)}</Private>}</p>
          </div>
        </div>
        {wallet === 0 && total === 0 && (
          <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-9 items-center hero-btn rounded-full px-4 text-xs font-bold">
            Get test USDC to start <span aria-hidden="true" className="ml-1">↗</span>
          </a>
        )}
      </section>

      <section aria-label="Ways to save">
        <SectionHeading title="Pick how you want to save" />
        {savingsBalance !== null && (
          <p className="mb-3 text-sm text-ink-soft">Money comes from your Savings account unless you pick another one.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <TypeCard
            icon={<LockIcon className="h-5 w-5" />}
            title="Lock"
            what="Locked until a date you pick."
            goodFor="Good for rent or fees you must not touch."
            rate="Example rate up to 12% a year"
            saved={sum(locks)}
          >
            <Button size="sm" fullWidth disabled={busy} onClick={() => open({ type: "new-lock" })}>
              Lock money
            </Button>
          </TypeCard>
          <TypeCard
            icon={<TargetIcon className="h-5 w-5" />}
            title="Target"
            what="Save toward a goal."
            goodFor="Good for a phone, a trip or a laptop."
            rate={`Example rate ${DEMO_RATES.target}% a year`}
            saved={sum(targets)}
          >
            <Button size="sm" fullWidth disabled={busy} onClick={() => open({ type: "new-target" })}>
              Set a goal
            </Button>
          </TypeCard>
        </div>
      </section>

      {locks.length + targets.length > 0 && (
        <section id="plans" aria-label="Your plans" className="scroll-mt-20">
          <SectionHeading title="Your plans" count={locks.length + targets.length} />
          <div className="grid gap-3 sm:grid-cols-2">
            {[...locks, ...targets].map((p) => (
              <PlanCard key={p.id} p={p} busy={busy} open={open} auto={autoSaveOn} />
            ))}
          </div>
        </section>
      )}

      <p className="text-center text-xs text-ink-mute">Testnet demo: rates are examples only and nothing is earned or paid.</p>
    </div>
    </PrivacyScope.Provider>
  );
}
