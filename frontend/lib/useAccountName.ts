"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { AccountsSummary } from "@/lib/accounts";

/** The name of the account a screen was opened for, to say where the money goes. */
export function useAccountName(userId: string | undefined, accountId: string | null): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!userId || !accountId) return;
    api<AccountsSummary>("/api/accounts")
      .then((s) => setName(s.accounts.find((a) => a.id === accountId)?.name ?? null))
      .catch(() => {});
  }, [userId, accountId]);
  return name;
}
