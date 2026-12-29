"use client";

import PersonAvatar from "@/components/PersonAvatar";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import AppShell from "@/components/AppShell";
import LocalQuote from "@/components/LocalQuote";
import UserSearch from "@/components/UserSearch";
import { Alert, Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatUSDC } from "@/lib/format";
import { MAX_INVOICE_NOTE, MAX_ITEM_NAME, MAX_ITEMS, totalOf } from "@/lib/invoices";

const blank = () => ({ name: "", qty: "1", price: "" });

export default function NewInvoicePage() {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [lines, setLines] = useState([blank()]);
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const items = lines.map((l) => ({ name: l.name.trim(), qty: Number(l.qty) || 0, price: Number(l.price) || 0 }));
  const total = totalOf(items);
  const set = (i: number, part: Partial<(typeof lines)[number]>) => setLines(lines.map((l, n) => (n === i ? { ...l, ...part } : l)));

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/invoices", { json: { toUsername: to, items, note, dueDate: due || null } });
      router.replace(`/invoices/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send it");
      setBusy(false);
    }
  }

  return (
    <AppShell title="New invoice" back flow onBack={to ? () => setTo("") : undefined}>
      <div className="mx-auto max-w-lg">
        {!to ? (
          <UserSearch label="Who is it for?" placeholder="Search @username or phone" recent onSelect={(u) => setTo(u.username)} />
        ) : (
          <form onSubmit={send} className="space-y-3">
            <Card className="flex items-center gap-3 py-2">
              <PersonAvatar username={to} size={36} />
              <p className="min-w-0 flex-1 truncate font-bold text-ink">@{to}</p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setTo("")}>Change</Button>
            </Card>

            {lines.map((line, i) => (
              <Card key={i} className="space-y-2">
                <Input label={lines.length > 1 ? `Item ${i + 1}` : "What are you billing for?"} placeholder="Bag of rice" value={line.name} maxLength={MAX_ITEM_NAME} onChange={(e) => set(i, { name: e.target.value })} required />
                <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2">
                  <Input label="How many" inputMode="numeric" value={line.qty} onChange={(e) => set(i, { qty: e.target.value.replace(/[^0-9]/g, "") })} required />
                  <Input label="Price each" prefix="$" inputMode="decimal" placeholder="0.00" value={line.price} onChange={(e) => set(i, { price: e.target.value.replace(/[^0-9.]/g, "") })} required />
                </div>
                {lines.length > 1 && (
                  <button type="button" onClick={() => setLines(lines.filter((_, n) => n !== i))} className="min-h-9 text-xs font-bold text-ink-mute">
                    Remove this item
                  </button>
                )}
              </Card>
            ))}
            {lines.length < MAX_ITEMS && (
              <Button type="button" variant="secondary" fullWidth onClick={() => setLines([...lines, blank()])}>Add another item</Button>
            )}

            <Input label="Due date (optional)" type="date" value={due} min={new Date().toLocaleDateString("en-CA")} onChange={(e) => setDue(e.target.value)} />
            <Input label="Note (optional)" placeholder="Thank you for your order" value={note} maxLength={MAX_INVOICE_NOTE} onChange={(e) => setNote(e.target.value)} />

            <Card className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-ink">Total</span>
                <span className="amount text-2xl font-extrabold text-ink">{formatUSDC(total)}</span>
              </div>
              <LocalQuote amount={total} fee={false} />
            </Card>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" size="lg" fullWidth loading={busy} disabled={!(total > 0)}>
              {total > 0 ? `Send invoice for ${formatUSDC(total)}` : "Add a price"}
            </Button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
