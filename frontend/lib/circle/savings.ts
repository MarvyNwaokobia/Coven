"use client";

import { api } from "@/lib/api-client";
import type { SavingsAction } from "@/lib/savings";
import { runChallenge, type ChallengeCredentials } from "./challenge";

/**
 * Run one savings action. Adding money may need two PIN approvals: first to let the savings contract
 * take that amount, then the move itself.
 */
export async function runSavingsAction(action: SavingsAction, onStep?: (step: "approve" | "action") => void): Promise<{ accountUpdated: boolean }> {
  for (let i = 0; i < 2; i++) {
    const creds = await api<ChallengeCredentials & { step: "approve" | "action" }>("/api/savings/challenge", {
      json: action,
    });
    onStep?.(creds.step);
    await runChallenge(creds);
    const result = await api<{ accountUpdated?: boolean }>("/api/savings/confirm", {
      json: { step: creds.step, name: "name" in action ? action.name : undefined, accountId: action.accountId },
    });
    if (creds.step === "action") return { accountUpdated: result.accountUpdated !== false };
  }
  throw new Error("Your approval is still settling. Nothing was moved - try again in a moment.");
}
