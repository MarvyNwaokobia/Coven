"use client";

import { useState } from "react";
import Sheet, { Chip } from "@/components/Sheet";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { DECLINE_REASON_MAX, DECLINE_REASONS } from "@/lib/decline";
import { formatUSDC } from "@/lib/format";
import type { Owed } from "@/lib/owed";

/** Confirms declining a money request, with a reason if the person wants to give one. */
export default function DeclineSheet({ owed, onClose, onDeclined }: { owed: Owed; onClose: () => void; onDeclined: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decline() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/payments/${owed.id}/reject`, { json: { reason } });
      onDeclined();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not decline");
      setBusy(false);
    }
  }

  return (
    <Sheet label="Decline request" busy={busy} onClose={onClose}>
      <div className="space-y-4 p-5">
        <div>
          <p className="text-base font-bold text-ink">
            Decline @{owed.username}&apos;s request for {formatUSDC(owed.amount)}?
          </p>
          <p className="mt-1 text-sm text-ink-soft">No money moves. They are told you declined.</p>
        </div>
        <div className="space-y-2.5">
          <Input
            label="Why? (optional)"
            placeholder="They will see this"
            value={reason}
            maxLength={DECLINE_REASON_MAX}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {DECLINE_REASONS.map((r) => (
              <Chip key={r} on={reason === r} onClick={() => setReason(reason === r ? "" : r)}>
                {r}
              </Chip>
            ))}
          </div>
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-2.5">
          <Button variant="secondary" size="lg" className="flex-1" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="lg" className="flex-1" loading={busy} onClick={decline}>
            Decline
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
