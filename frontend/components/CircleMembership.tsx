"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/components/Sheet";
import UserSearch from "@/components/UserSearch";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/api-client";

/** Asking more people into a circle, and leaving it. */
export default function CircleMembership({ circleId, name, onInvited }: { circleId: string; name: string; onInvited: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState<"invite" | "leave" | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function show(next: "invite" | "leave" | null) {
    setOpen(next);
    setPeople([]);
    setError("");
  }

  async function run(action: "invite" | "leave") {
    setBusy(true);
    setError("");
    try {
      await api(`/api/circles/${circleId}/${action}`, { json: action === "invite" ? { usernames: people } : {} });
      if (action === "leave") router.replace("/circles");
      else {
        show(null);
        onInvited();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2.5">
      <Button variant="secondary" size="md" className="flex-1" onClick={() => show("invite")}>
        + Invite more people
      </Button>
      <Button variant="danger" size="md" onClick={() => show("leave")}>
        Leave circle
      </Button>

      {open === "invite" && (
        <Sheet label="Invite people" busy={busy} onClose={() => show(null)}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">Invite to {name}</p>
            {people.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {people.map((p) => (
                  <li key={p}>
                    <button type="button" aria-label={`Remove @${p}`} onClick={() => setPeople((list) => list.filter((x) => x !== p))} className="min-h-9 cursor-pointer rounded-full border border-line bg-surface-2 px-3.5 text-xs font-bold text-ink">
                      @{p} ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <UserSearch label="" placeholder="Add by @username" onSelect={(u) => setPeople((list) => (list.includes(u.username) ? list : [...list, u.username]))} />
            <p className="text-xs text-ink-mute">They join once they accept.</p>
            {error && <Alert>{error}</Alert>}
            <Button size="lg" fullWidth loading={busy} disabled={people.length === 0} onClick={() => run("invite")}>
              {people.length ? `Send ${people.length} invitation${people.length === 1 ? "" : "s"}` : "Choose someone"}
            </Button>
          </div>
        </Sheet>
      )}

      {open === "leave" && (
        <Sheet label="Leave circle" busy={busy} onClose={() => show(null)}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">Leave {name}?</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>You stop seeing its splits and goals.</li>
              <li>Payments you already made stay in your history.</li>
              <li>To come back, someone has to invite you again.</li>
            </ul>
            {error && <Alert>{error}</Alert>}
            <div className="flex gap-2.5">
              <Button variant="secondary" size="lg" className="flex-1" disabled={busy} onClick={() => show(null)}>
                Stay
              </Button>
              <Button variant="danger" size="lg" className="flex-1" loading={busy} onClick={() => run("leave")}>
                Leave
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
