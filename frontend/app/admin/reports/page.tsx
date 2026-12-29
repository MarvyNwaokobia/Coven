"use client";

import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { PageLoader } from "@/components/Loader";
import { Alert, Button, Card, EmptyState } from "@/components/ui";
import { ShieldIcon } from "@/components/Icons";
import { api } from "@/lib/api-client";
import { relativeTime } from "@/lib/format";
import type { ReportedPerson } from "@/lib/reports";
import { useAuth } from "@/lib/useAuth";

/** For the team: who has been reported, why, and by whom. */
export default function ReportsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<{ available: boolean; people: ReportedPerson[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!user) return;
    api<{ available: boolean; people: ReportedPerson[] }>("/api/admin/reports")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load"));
  }, [user]);
  useEffect(load, [load]);

  async function check(person: ReportedPerson) {
    setBusy(person.id);
    setError("");
    try {
      await api("/api/admin/reports", { json: { reviewed: person.reports.filter((r) => !r.reviewed).map((r) => r.id) } });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy("");
    }
  }

  return (
    <AppShell title="Reports" back>
      <div className="mx-auto max-w-xl space-y-3">
        {error && <Alert>{error}</Alert>}
        {!data ? (
          !error && <PageLoader />
        ) : !data.available ? (
          <Alert>Reports are not switched on yet. Run 024_reports.sql in Supabase.</Alert>
        ) : data.people.length === 0 ? (
          <EmptyState icon={<ShieldIcon className="h-5 w-5" />} title="Nothing reported" subtitle="Reports show up here when someone blocks a person." />
        ) : (
          data.people.map((p) => (
            <Card key={p.id} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-extrabold text-ink">@{p.username}</p>
                  <p className="text-xs text-ink-mute">
                    Reported by {p.reporters} {p.reporters === 1 ? "person" : "people"}
                  </p>
                </div>
                {p.open > 0 ? (
                  <Button variant="secondary" size="md" loading={busy === p.id} onClick={() => check(p)}>
                    Mark checked
                  </Button>
                ) : (
                  <span className="text-xs font-bold text-pos">✓ Checked</span>
                )}
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {p.reports.map((r) => (
                  <li key={r.id} className={`py-2.5 ${r.reviewed ? "opacity-60" : ""}`}>
                    <p className="break-words text-sm font-semibold text-ink">{r.reason ?? "No reason given"}</p>
                    {r.context && <p className="break-words text-xs text-ink-soft">{r.context}</p>}
                    <p className="text-xs text-ink-mute">
                      @{r.by} · {relativeTime(r.at)}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
