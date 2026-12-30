"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import DeclineSheet from "@/components/DeclineSheet";
import PaySheet from "@/components/PaySheet";
import RequestSafety from "@/components/RequestSafety";
import SafetyNotes from "@/components/SafetyNotes";
import { PageLoader } from "@/components/Loader";
import { Alert, Avatar, Button, Card, EmptyState } from "@/components/ui";
import { SwapIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { formatUSDC, relativeTime, formatIn } from "@/lib/format";
import { owedTotal, type Owed, type OwedSummary } from "@/lib/owed";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import { useAuth } from "@/lib/useAuth";
import { useCached } from "@/lib/useCached";

const SIDES = [
  { key: "toYou", title: "Owed to you", empty: "Nobody owes you anything right now." },
  { key: "byYou", title: "You owe", empty: "You do not owe anyone. Well done." },
] as const;

export default function OwedPage() {
  const { user } = useAuth();
  const [data, setData] = useCached<OwedSummary | null>("owed", null);
  const [side, setSide] = useState<"toYou" | "byYou">("toYou");
  const [busy, setBusy] = useState("");
  const [paying, setPaying] = useState<Owed | null>(null);
  const [declining, setDeclining] = useState<Owed | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!user) return;
    api<OwedSummary>("/api/owed")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load"));
  }, [user, setData]);
  useEffect(load, [load]);
  useActivityRealtime(user?.id, load);

  // A link can ask for the second list: /owed?you
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("you")) setSide("byYou");
  }, []);

  async function remind(o: Owed) {
    setBusy(o.id + o.personId);
    setError("");
    try {
      await api("/api/owed", { json: { id: o.id, personId: o.personId } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the reminder");
    } finally {
      setBusy("");
    }
  }

  const list = data?.[side] ?? [];

  return (
    <AppShell title="Who owes what" back>
      <div className="mx-auto max-w-lg space-y-4">
        {error && <Alert>{error}</Alert>}
        {!data ? (
          !error && <PageLoader />
        ) : (
          <>
            <div role="tablist" className="grid grid-cols-2 gap-3">
              {SIDES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  aria-selected={side === s.key}
                  onClick={() => setSide(s.key)}
                  className={`cursor-pointer rounded-3xl border-2 bg-surface p-4 text-left shadow-e1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${side === s.key ? "border-accent" : "border-transparent"}`}
                >
                  <span className="block text-xs font-semibold text-ink-mute">{s.title}</span>
                  <span className="amount mt-1 block text-2xl font-extrabold text-ink">{formatUSDC(owedTotal(data[s.key]))}</span>
                  <span className="block text-xs text-ink-mute">
                    {data[s.key].length} unpaid
                  </span>
                </button>
              ))}
            </div>

            {list.length === 0 ? (
              <EmptyState icon={<SwapIcon className="h-5 w-5" />} title="All settled" subtitle={SIDES.find((s) => s.key === side)!.empty} />
            ) : (
              <ul className="space-y-2.5">
                {list.map((o) => (
                  <li key={o.kind + o.id + o.personId}>
                    <Card>
                      <div className="flex items-center gap-3">
                        <Avatar username={o.username} avatarUrl={o.avatar} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">@{o.username}</p>
                          <p className="truncate text-xs text-ink-soft">{o.what || (o.kind === "split" ? "Bill split" : o.kind === "invoice" ? "Invoice" : "Money request")}</p>
                          <p className="text-xs text-ink-mute">
                            {o.kind === "split" ? "Split" : o.kind === "invoice" ? "Invoice" : "Request"} · {relativeTime(o.at)}
                            {o.late && <span className="font-bold text-warn"> · Past deadline</span>}
                            {o.overdue && <span className="font-bold text-warn"> · Overdue</span>}
                          </p>
                        </div>
                        <p className="amount shrink-0 text-base font-extrabold text-ink">{formatUSDC(o.amount)}</p>
                      </div>
                      <div className="mt-3">
                        {side === "toYou" ? (
                          o.late ? (
                            <OpenButton href={o.circleId ? `/circles/${o.circleId}` : "/circles"} label="Open the split" />
                          ) : (
                            <Button
                              variant="secondary"
                              size="md"
                              fullWidth
                              loading={busy === o.id + o.personId}
                              disabled={Boolean(o.remindedAt)}
                              onClick={() => remind(o)}
                            >
                              {o.remindedAt ? "✓ Reminded today" : `Remind @${o.username}`}
                            </Button>
                          )
                        ) : o.kind === "invoice" ? (
                          // Items, paying and declining are all on the invoice itself.
                          <OpenButton href={`/invoices/${o.id}`} label={`View and pay ${o.local ? formatIn(o.local.currency, o.local.total) : formatUSDC(o.amount)}`} />
                        ) : o.late ? (
                          <OpenButton href={o.circleId ? `/circles/${o.circleId}` : "/circles"} label="Open the split" />
                        ) : (
                          <div className="space-y-2">
                            <div className={o.kind === "request" ? "grid grid-cols-2 gap-2" : ""}>
                              {o.kind === "request" && (
                                <Button variant="secondary" size="md" onClick={() => setDeclining(o)}>
                                  Decline
                                </Button>
                              )}
                              <Button size="md" fullWidth onClick={() => setPaying(o)}>
                                Pay {formatUSDC(o.amount)}
                              </Button>
                            </div>
                            {o.kind === "request" && (
                              <>
                                <SafetyNotes known={o.known} warnings={o.warnings} first="First request from them" />
                                <RequestSafety from={{ requestId: o.id }} username={o.username} onBlocked={load} />
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {declining && <DeclineSheet key={declining.id} owed={declining} onClose={() => setDeclining(null)} onDeclined={load} />}
      {paying && <PaySheet key={paying.id} owed={paying} onClose={() => setPaying(null)} onPaid={load} />}
    </AppShell>
  );
}

function OpenButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex min-h-11 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
      {label}
    </Link>
  );
}
