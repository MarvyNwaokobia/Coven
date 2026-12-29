"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

/** What the wallet holds, or null while it is being read and when it cannot be. */
export function useWallet(): number | null {
  const [wallet, setWallet] = useState<number | null>(null);
  useEffect(() => {
    api<{ usdc: string }>("/api/balance").then((b) => setWallet(Number(b.usdc))).catch(() => {});
  }, []);
  return wallet;
}
