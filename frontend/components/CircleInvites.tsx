"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RequestSafety from "@/components/RequestSafety";
import SafetyNotes from "@/components/SafetyNotes";
import { Alert, Button, Card, SectionHeading } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useActivityRealtime } from "@/lib/useActivityRealtime";
import type { Invite } from "@/lib/server/invites";

/** Circles you have been asked to join. Nothing happens until you say yes. */
export default function CircleInvites({ userId }: { userId?: string }) {
  const router = useRouter();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!userId) return;
    api<{ invites?: Invite[] }>("/api/circles/invites").then((r) => setInvites(r.invites ?? [])).catch(() => {});
  }, [userId]);
  useEffect(load, [load]);
  useActivityRealtime(userId, load);

  async function answer(circleId: string, accept: boolean) {
    setBusy(circleId + accept);
    setError("");
    try {
      await api("/api/circles/invites", { json: { circleId, accept } });
      if (accept) router.push(`/circles/${circleId}`);
      else load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      setBusy("");
    }
  }

  if (invites.length === 0) return null;
  return (
    <section id="invites" aria-label="Circle invitations">
      <SectionHeading title="Circle invitations" count={invites.length} />
      {error && <Alert>{error}</Alert>}
      <ul className="space-y-2.5">
        {invites.map((i) => (
          <li key={i.circleId}>
            <Card className="space-y-3">
              <div className="flex items-center gap-3">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg">
                  {i.emoji}
                </span>
                <p className="min-w-0 flex-1 text-sm text-ink">
                  <span className="block truncate font-bold">{i.name}</span>
                  <span className="block text-xs text-ink-soft">
                    @{i.from} invited you · {i.members} member{i.members === 1 ? "" : "s"}
                  </span>
                </p>
              </div>
              <SafetyNotes known={i.known} warnings={i.warnings} first="You have never paid each other." />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="md" loading={busy === i.circleId + false} onClick={() => answer(i.circleId, false)}>
                  Decline
                </Button>
                <Button size="md" loading={busy === i.circleId + true} onClick={() => answer(i.circleId, true)}>
                  Join
                </Button>
              </div>
              <RequestSafety from={{ circleId: i.circleId }} username={i.from} onBlocked={load} />
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
