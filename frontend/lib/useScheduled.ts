"use client";

import { useCallback, useEffect } from "react";
import { api } from "@/lib/api-client";
import { useCached } from "@/lib/useCached";
import { useAuth } from "@/lib/useAuth";
import { localDate } from "@/lib/insights";
import type { Scheduled } from "@/lib/schedule";

export function useScheduled() {
  const { user } = useAuth();
  const [data, setData] = useCached<{ available: boolean; items: Scheduled[] } | null>("scheduled", null);
  const load = useCallback(() => {
    if (user) api<{ available: boolean; items: Scheduled[] }>("/api/scheduled").then(setData).catch(() => {});
  }, [user, setData]);
  useEffect(load, [load]);
  // The date on this device, which is the one people plan by.
  const today = localDate(new Date().toISOString(), new Date().getTimezoneOffset());
  return { data, load, today };
}

export const payLink = (s: Scheduled) =>
  `/send?${new URLSearchParams({ to: s.to!, amount: String(s.amount), note: s.name, scheduled: s.id, turn: s.nextDate, ...(s.category ? { category: s.category } : {}) })}`;
