"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import CategoryChips from "@/components/CategoryChips";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, Card, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";
import type { Business } from "@/lib/server/business";

export default function BusinessSettingsPage() {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState<{ available: boolean; business: Business | null } | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api<{ available: boolean; business: Business | null }>("/api/business")
      .then((r) => {
        setLoaded(r);
        setName(r.business?.name ?? "");
        setCategory(r.business?.category ?? null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load"));
  }, [user]);

  async function save(nextName: string | null) {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api("/api/business", { method: "PUT", json: { name: nextName, category: nextName === null ? null : category } });
      setLoaded({ available: true, business: nextName === null ? null : { name: nextName.trim(), category: category as Business["category"] } });
      if (nextName === null) {
        setName("");
        setCategory(null);
      }
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Sell with Coven" back>
      <div className="mx-auto max-w-lg space-y-4">
        {!loaded ? (
          error ? <Alert>{error}</Alert> : <PageLoader />
        ) : !loaded.available ? (
          <Alert>This switches on once the database has the tracking update.</Alert>
        ) : (
          <>
            <Card className="space-y-4">
              <p className="text-sm text-ink-soft">
                People paying you will see your business name, and their payment is sorted for them.
              </p>
              <Input label="Business name" autoCapitalize="words" value={name} maxLength={50} placeholder="e.g. Mama Put" onChange={(e) => { setName(e.target.value); setSaved(false); }} />
              <div className="space-y-2">
                <p className="text-sm font-bold text-ink">
                  What do you sell? <span className="font-medium text-ink-mute">Optional</span>
                </p>
                <CategoryChips value={category} onChange={(c) => { setCategory(c); setSaved(false); }} />
              </div>
              {error && <Alert>{error}</Alert>}
              <Button fullWidth size="lg" loading={busy} disabled={!name.trim()} onClick={() => save(name)}>
                {saved && loaded.business ? "Saved" : loaded.business ? "Save changes" : "Turn on"}
              </Button>
            </Card>
            {loaded.business && (
              <>
                <Link href="/business" className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-e1">
                  <span className="text-sm font-bold text-ink">See your sales</span>
                  <span className="text-xs font-bold text-accent">Open</span>
                </Link>
                <Button fullWidth variant="secondary" disabled={busy} onClick={() => save(null)}>
                  Stop selling
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
