"use client";

import { useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import Sheet from "@/components/Sheet";
import CategoryChips from "@/components/CategoryChips";
import Private, { EyeToggle } from "@/components/Private";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, EmptyState, Input } from "@/components/ui";
import { HistoryIcon } from "@/components/Icons";
import { payLink, useScheduled } from "@/lib/useScheduled";
import { daysUntil, dueLabel, type Scheduled } from "@/lib/schedule";
import { categoryFromNote, categoryLabel } from "@/lib/categories";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";

function NewSheet({ today, onClose, onSaved }: { today: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [every, setEvery] = useState<Scheduled["every"]>("month");
  const [date, setDate] = useState(today);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const category = picked === undefined ? categoryFromNote(name) : picked;

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/api/scheduled", { json: { name, to, amount, every, date, category } });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save it");
      setBusy(false);
    }
  }

  return (
    <Sheet label="New scheduled payment" busy={busy} onClose={onClose}>
      <div className="space-y-4 p-5">
        <p className="text-base font-bold text-ink">New scheduled payment</p>
        <Input label="What is it?" placeholder="Rent, data, school fees" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <Input label="Pay who? (optional)" placeholder="Their Coven username" data-pad="search" value={to} autoCapitalize="none" autoCorrect="off" onChange={(e) => setTo(e.target.value)} />
        <Input label={to ? "Amount in USDC" : "Amount in USDC (optional)"} inputMode="decimal" data-pad="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <div role="group" aria-label="How often" className="grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1">
          {(["week", "month"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={every === v} onClick={() => setEvery(v)} className={`min-h-10 cursor-pointer rounded-full text-sm font-bold ${every === v ? "bg-surface text-ink shadow-e1" : "text-ink-soft"}`}>
              Every {v}
            </button>
          ))}
        </div>
        <Input label="First date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink-soft">Category (optional)</p>
          <div className="min-w-0 [&>div]:mx-0 [&>div]:px-0">
            <CategoryChips row value={category} onChange={setPicked} />
          </div>
        </div>
        {error && <Alert>{error}</Alert>}
        <Button fullWidth size="lg" loading={busy} disabled={!name.trim() || !date} onClick={save}>
          Save
        </Button>
      </div>
    </Sheet>
  );
}

export default function ScheduledPage() {
  const { data, load, today } = useScheduled();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function change(run: () => Promise<unknown>) {
    setError("");
    try {
      await run();
      setRemoving(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
    }
  }

  return (
    <AppShell title="Scheduled money" back action={<EyeToggle scope="history" />}>
      <div className="mx-auto max-w-lg space-y-3">
        <p className="text-sm text-ink-soft">We remind you here and on Home. Nothing is sent until you confirm it with your PIN.</p>
        {error && <Alert>{error}</Alert>}
        {!data ? (
          <PageLoader />
        ) : !data.available ? (
          <Alert>Scheduled money switches on once the database has the update.</Alert>
        ) : (
          <>
            {data.items.length === 0 && <EmptyState icon={<HistoryIcon className="h-5 w-5" />} title="Nothing scheduled" subtitle="Add rent, data or anything that comes round." />}
            <ul className="space-y-3">
              {data.items.map((s) => {
                const days = daysUntil(s.nextDate, today);
                return (
                  <li key={s.id} className="rounded-3xl bg-surface p-4 shadow-e1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{s.name}</p>
                        <p className="truncate text-xs text-ink-mute">
                          Every {s.every}
                          {s.to && ` · to @${s.to}`}
                          {s.category && ` · ${categoryLabel(s.category)}`}
                        </p>
                        <p className={`mt-1 text-xs font-bold ${days < 0 ? "text-neg" : days <= 3 ? "text-warn" : "text-ink-soft"}`}>
                          {dueLabel(days)} · {new Date(`${s.nextDate}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                        </p>
                      </div>
                      {s.amount !== null && <p className="amount shrink-0 text-lg font-extrabold text-ink"><Private scope="history">{formatUSDC(s.amount)}</Private></p>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {s.to && (
                        <Link href={payLink(s)} className="flex min-h-10 items-center rounded-full bg-brand px-4 text-sm font-bold text-white">
                          Pay now
                        </Link>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => change(() => api("/api/scheduled", { method: "PUT", json: { id: s.id, from: s.nextDate } }))}>
                        Mark as paid
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => (removing === s.id ? change(() => api(`/api/scheduled?id=${s.id}`, { method: "DELETE" })) : setRemoving(s.id))}
                      >
                        {removing === s.id ? "Tap again to remove" : "Remove"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Button fullWidth size="lg" onClick={() => setAdding(true)}>
              + Add scheduled payment
            </Button>
          </>
        )}
      </div>
      {adding && (
        <NewSheet
          today={today}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </AppShell>
  );
}
