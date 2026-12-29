"use client";

import { api } from "@/lib/api-client";
import type { SavingsAction } from "@/lib/savings";
import { runChallenge, type ChallengeCredentials } from "./challenge";

/**
 * Run one savings action, normally with one PIN. A wallet that cannot combine the permission to take
 * the amount with the move itself is asked for the two in turn.
 */
export async function runSavingsAction(action: SavingsAction, onStep?: (step: "approve" | "action") => void): Promise<{ accountUpdated: boolean; savedNow?: boolean }> {
  for (let i = 0; i < 2; i++) {
    const creds = await api<ChallengeCredentials & { step: "approve" | "action"; batched: boolean }>("/api/savings/challenge", {
      json: action,
    });
    onStep?.(creds.step);
    await runChallenge(creds);
    const result = await api<{ accountUpdated?: boolean; savedNow?: boolean }>("/api/savings/confirm", {
      json: {
        step: creds.step,
        batched: creds.batched,
        name: "name" in action ? action.name : undefined,
        accountId: action.accountId,
        rule: action.action === "auto-save" || action.action === "stop-auto-save" ? action : undefined,
      },
    });
    if (creds.step === "action") return { accountUpdated: result.accountUpdated !== false, savedNow: result.savedNow };
  }
  throw new Error("Your approval is still settling. Nothing was moved - try again in a moment.");
}
