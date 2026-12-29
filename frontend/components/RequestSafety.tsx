"use client";

import { useState } from "react";
import Sheet, { Chip } from "@/components/Sheet";
import { Alert, Button, Input } from "@/components/ui";
import { api } from "@/lib/api-client";
import { REPORT_REASON_MAX, REPORT_REASONS } from "@/lib/reports";

/**
 * Under a money request or circle invitation: a way to report the person behind it, block them,
 * or both.
 */
export default function RequestSafety({ from, username, onBlocked }: { from: { requestId: string } | { circleId: string } | { invoiceId: string }; username: string; onBlocked: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"report" | "block" | "both" | null>(null);
  const [reported, setReported] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");

  async function send(action: "report" | "block" | "both") {
    const report = action !== "block";
    const block = action !== "report";
    setBusy(action);
    setError("");
    try {
      await api("/api/blocks", { json: { ...from, reason: report ? reason : "", block, report } });
      setOpen(false);
      if (block) onBlocked();
      else setReported(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not do that");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="w-full space-y-2">
      {reported && (
        <p role="status" className="text-xs font-semibold text-ink-soft">
          Reported. Our team will look at it.
        </p>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-9 cursor-pointer rounded-full border border-line px-3.5 text-xs font-semibold text-ink-mute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Report or block
      </button>
      {open && (
        <Sheet label="Report or block" busy={busy !== null} onClose={() => setOpen(false)}>
          <div className="space-y-4 p-5">
            <p className="text-base font-bold text-ink">Report or block @{username}</p>
            <div className="space-y-2.5">
              <Input
                label="Why report? (optional)"
                placeholder="Only the Coven team sees this"
                value={reason}
                maxLength={REPORT_REASON_MAX}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {REPORT_REASONS.map((r) => (
                  <Chip key={r} on={reason === r} onClick={() => setReason(reason === r ? "" : r)}>
                    {r}
                  </Chip>
                ))}
              </div>
            </div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>
                <b>Report</b> tells our team. What they sent stays here for you to answer.
              </li>
              <li>
                <b>Block</b> declines it and stops them asking again. They are not told, and you can unblock them in Settings.
              </li>
            </ul>
            {error && <Alert>{error}</Alert>}
            <div className="space-y-2.5">
              <Button variant="danger" size="lg" fullWidth loading={busy === "both"} disabled={busy !== null} onClick={() => send("both")}>
                Report and block
              </Button>
              <div className="flex gap-2.5">
                <Button variant="secondary" size="lg" className="flex-1" loading={busy === "report"} disabled={busy !== null} onClick={() => send("report")}>
                  Report
                </Button>
                <Button variant="secondary" size="lg" className="flex-1" loading={busy === "block"} disabled={busy !== null} onClick={() => send("block")}>
                  Block
                </Button>
              </div>
              <Button variant="secondary" size="lg" fullWidth disabled={busy !== null} onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
