"use client";

// Every automatic plan: how far the balance goes, and what to do when it does not.
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, Card, EmptyState, Input } from "@/components/ui";
import { SwapIcon } from "@/components/Icons";
import Private, { EyeToggle } from "@/components/Private";
import { PrivacyScope } from "@/lib/useBalanceHidden";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { useAuth } from "@/lib/useAuth";
import { coverageText, type PlansAnswer, type PlanView } from "@/lib/plans";
import { AUTO_SAVE_EVERY } from "@/lib/savings";
import { SCHEDULE_EVERY } from "@/lib/accounts";

const rhythm = (p: PlanView) =>
  (p.kind === "add" ? SCHEDULE_EVERY : AUTO_SAVE_EVERY).find((e) => e.seconds * 1000 === p.step)?.each ??
  // The testing auto-save is timed by the server, not by its stored period.
  "every 3 minutes";

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const linkButton =
  "inline-flex min-h-9 items-center justify-center rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function Plan({ p, busy, act }: { p: PlanView; busy: boolean; act: (p: PlanView, action: string, amount?: string) => Promise<boolean> }) {
  const [amount, setAmount] = useState<string | null>(null);
  const short = !p.paused && (p.waiting || p.covered === 0);
  const addHref = p.from === "main" ? "/receive" : `/accounts?open=${p.from}`;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (await act(p, "amount", amount!)) setAmount(null);
  }

  return (
    <Card className={short ? "border border-accent-line" : ""}>
      <p className="text-sm font-bold text-ink">
        {p.kind === "add" ? "Into" : "Save into"} {p.name}
      </p>
      <p className="text-xs text-ink-mute">
        <Private>{formatUSDC(p.amount)}</Private> {rhythm(p)} from {p.fromName}
        {p.times !== null && ` · ${p.times} to go`}
      </p>
      <p className={`mt-2 text-sm font-semibold ${p.paused || short ? "text-accent" : "text-ink-soft"}`}>
        {p.paused ? "Paused. Nothing moves until you resume." : p.waiting ? "Waiting: not enough money yet." : coverageText(p.covered, p.times) + "."}
      </p>
      {!p.paused && !p.waiting && <p className="text-xs text-ink-mute">Next: {p.next <= Date.now() ? "now" : when(p.next)}</p>}

      {amount !== null ? (
        <form onSubmit={save} className="mt-3 space-y-2">
          <Input label="New amount each time" prefix="$" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} required autoFocus />
          <div className="flex gap-2">
            <Button size="sm" type="submit" loading={busy}>Save amount</Button>
            <Button size="sm" type="button" variant="secondary" onClick={() => setAmount(null)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {p.paused ? (
            <Button size="sm" disabled={busy} onClick={() => act(p, "resume")}>Resume</Button>
          ) : (
            <>
              <Link href={addHref} className={linkButton}>Add money</Link>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(p, "skip")}>Skip this one</Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(p, "pause")}>Pause</Button>
            </>
          )}
          {p.kind === "add" ? (
            <>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAmount(String(p.amount))}>Change amount</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(p, "stop")}>Stop</Button>
            </>
          ) : (
            // Both change what the savings contract allows, so they need a PIN.
            <>
              <Link href={`/savings?change=${p.id}`} className={linkButton}>Change amount</Link>
              <Link href={`/savings?stop=${p.id}`} className={linkButton}>Stop</Link>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

export default function PlansPage() {
  const { user } = useAuth();
  const [data, setData] = useState<PlansAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<PlansAnswer>("/api/plans"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your plans");
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // The daily run does this once deployed; on a developer's computer, this page does.
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !data?.plans.length) return;
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [data, load]);

  async function act(p: PlanView, action: string, amount?: string) {
    setBusy(true);
    setError("");
    try {
      await api("/api/plans", { json: { kind: p.kind, id: p.id, action, amount } });
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Automatic plans" subtitle="What moves by itself" back>
      <PrivacyScope.Provider value="plans">
        <div className="mx-auto max-w-4xl space-y-3">
          {error && <Alert>{error}</Alert>}
          {!data ? (
            !error && <PageLoader />
          ) : data.plans.length === 0 ? (
            <EmptyState icon={<SwapIcon className="h-5 w-5" />} title="Nothing is automatic yet" subtitle="Turn on auto-add from an account, or auto-save from a lock or goal." />
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-ink-mute">
                  Main has <Private>{formatUSDC(data.pools.main ?? 0)}</Private> free. Money still to come in is not counted.
                </p>
                <EyeToggle />
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.plans.map((p) => (
                  <Plan key={p.key} p={p} busy={busy} act={act} />
                ))}
              </div>
            </>
          )}
        </div>
      </PrivacyScope.Provider>
    </AppShell>
  );
}
