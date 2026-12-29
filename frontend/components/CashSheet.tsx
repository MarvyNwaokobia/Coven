"use client";

import { useState } from "react";
import CategoryChips from "@/components/CategoryChips";
import SearchPicker from "@/components/SearchPicker";
import Sheet, { Chip } from "@/components/Sheet";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { categoryFromNote } from "@/lib/categories";
import { DISPLAY_CURRENCIES } from "@/lib/currency";
import { useCurrency } from "@/lib/useCurrency";
import type { SpendingItem } from "@/lib/tracking-types";

const LAST = "coven.cash-currency";
const dayOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const yesterday = () => dayOf(new Date(Date.now() - 86_400_000));

function lastCurrency() {
  try {
    return localStorage.getItem(LAST) ?? "";
  } catch {
    return "";
  }
}

/** Writes down cash spent, or changes an entry. No money moves. */
export default function CashSheet({ entry, onClose, onSaved }: { entry: SpendingItem | null; onClose: () => void; onSaved: () => void }) {
  const { currency: local } = useCurrency();
  const [chosen, setChosen] = useState(entry?.cash?.currency ?? lastCurrency());
  const currency = chosen || local.code;
  const [amount, setAmount] = useState(entry?.cash ? String(entry.cash.amount) : "");
  const [category, setCategory] = useState(entry && entry.category !== "none" ? entry.category : null);
  const [picked, setPicked] = useState(Boolean(entry));
  const [note, setNote] = useState(entry?.cash?.note ?? "");
  const [day, setDay] = useState(dayOf(entry ? new Date(entry.at) : new Date()));
  const [dating, setDating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = parseFloat(amount) || 0;
  const today = dayOf(new Date());
  const earlier = day !== today && day !== yesterday();
  // Until one is tapped, the note suggests it: "keke fare" is transport.
  const shown = picked ? category : categoryFromNote(note);

  async function send(remove = false) {
    setBusy(true);
    setError("");
    try {
      if (remove) await api(`/api/cash?id=${entry!.ref}`, { method: "DELETE" });
      else {
        // Keep the time when the day is unchanged; a day picked from the past counts at midday.
        const at = entry && dayOf(new Date(entry.at)) === day ? entry.at : day === today ? new Date().toISOString() : new Date(`${day}T12:00:00`).toISOString();
        await api("/api/cash", { method: entry ? "PUT" : "POST", json: { id: entry?.ref, amount: value, currency, category: shown, note, at } });
        try {
          localStorage.setItem(LAST, currency);
        } catch {}
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <Sheet label="Cash spent" busy={busy} onClose={onClose}>
      <div className="space-y-3 p-5 pb-0">
        <div>
          <p className="text-base font-bold text-ink">{entry ? "Change this cash entry" : "Log cash you spent"}</p>
          <p className="mt-1 text-xs text-ink-soft">It counts in your charts and limits. No money leaves your wallet.</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Input label="How much?" inputMode="decimal" autoFocus={!entry} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
          </div>
          <SearchPicker
            label="Currency"
            searchLabel="Search currency or code"
            value={currency}
            onChange={setChosen}
            options={DISPLAY_CURRENCIES.map((c) => ({ value: c.code, label: c.name, detail: c.code }))}
            trigger={<>{currency} ▾</>}
            triggerClassName="min-h-12 shrink-0 cursor-pointer rounded-lg border border-line bg-surface-2 px-4 text-sm font-bold text-ink"
          />
        </div>
        <Input label="What was it? (optional)" placeholder="Keke fare" maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} />
        <CategoryChips row value={shown} onChange={(c) => { setPicked(true); setCategory(c); }} />
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={day === today} onClick={() => { setDay(today); setDating(false); }}>
            Today
          </Chip>
          <Chip on={day === yesterday()} onClick={() => { setDay(yesterday()); setDating(false); }}>
            Yesterday
          </Chip>
          <Chip on={earlier} onClick={() => setDating(true)}>
            {earlier ? new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "Another day"}
          </Chip>
          {dating && <Input type="date" aria-label="Day you spent it" max={today} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />}
        </div>
        {entry && (
          <Button fullWidth variant="danger" disabled={busy} onClick={() => send(true)}>
            Delete entry
          </Button>
        )}
        {/* Stays in view above the keyboard, however far the rest has to scroll. */}
        <div className="sticky bottom-0 -mx-5 space-y-2 bg-surface px-5 pb-4 pt-2">
          {error && <Alert>{error}</Alert>}
          <Button fullWidth size="lg" loading={busy} disabled={!value} onClick={() => send()}>
            {entry ? "Save changes" : value ? "Save" : "Enter an amount"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
