"use client";

import { useState } from "react";
import Sheet from "@/components/Sheet";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/api-client";

/**
 * Under a money request: a warning when the person is new to you, and a way to report and block them.
 */
export default function RequestSafety({ requestId, username, known, onBlocked }: { requestId: string; username: string; known?: boolean; onBlocked: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function block() {
    setBusy(true);
    setError("");
    try {
      await api("/api/blocks", { json: { requestId } });
      setOpen(false);
      onBlocked();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not block them");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full space-y-2">
      {known === false && (
        <p role="note" className="rounded-2xl bg-warn-soft px-3 py-2 text-xs font-semibold text-warn">
          You and @{username} have never paid each other. Pay only if you know them and why they are asking.
        </p>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-9 cursor-pointer rounded-full border border-line px-3.5 text-xs font-semibold text-ink-mute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Block or report
      </button>
      {open && (
        <Sheet label="Report and block" busy={busy} onClose={() => setOpen(false)}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">Report and block @{username}?</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>Their request is declined. No money moves.</li>
              <li>They cannot request money from you again, and they are not told.</li>
              <li>We can see that you reported them.</li>
              <li>Unblock them any time in Settings, under Privacy.</li>
            </ul>
            {error && <Alert>{error}</Alert>}
            <div className="flex gap-2.5">
              <Button variant="secondary" size="lg" className="flex-1" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="lg" className="flex-1" loading={busy} onClick={block}>
                Block
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
