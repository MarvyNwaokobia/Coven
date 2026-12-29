"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, Card } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/useAuth";

export default function BlockedPage() {
  const { user } = useAuth();
  const [people, setPeople] = useState<{ id: string; username: string }[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!user) return;
    api<{ blocked: { id: string; username: string }[] }>("/api/blocks")
      .then((r) => setPeople(r.blocked))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load"));
  }, [user]);
  useEffect(load, [load]);

  async function unblock(id: string) {
    setError("");
    try {
      await api("/api/blocks", { json: { unblock: id } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not unblock");
    }
  }

  return (
    <AppShell title="Blocked people" back>
      <div className="mx-auto max-w-lg space-y-3">
        {error && <Alert>{error}</Alert>}
        {!people ? (
          !error && <PageLoader />
        ) : people.length === 0 ? (
          <Card className="p-5 text-sm text-ink-soft">You have not blocked anyone.</Card>
        ) : (
          people.map((p) => (
            <Card key={p.id} className="flex items-center justify-between gap-3">
              <span className="truncate text-sm font-bold text-ink">@{p.username}</span>
              <Button variant="secondary" size="sm" onClick={() => unblock(p.id)}>
                Unblock
              </Button>
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
