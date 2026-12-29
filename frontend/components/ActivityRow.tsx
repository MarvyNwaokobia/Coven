"use client";

import { ReactNode } from "react";
import { Avatar } from "./ui";
import { formatUSDC, relativeTime } from "@/lib/format";
import type { ActivityItem } from "@/lib/types";
import {
  SendIcon,
  ReceiveIcon,
  RequestIcon,
  CashoutIcon,
  UserGroupIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  BanknoteIcon,
  LockIcon,
  TargetIcon,
} from "./Icons";

export const ACTIVITY_LABELS: Record<ActivityItem["type"], (a: ActivityItem) => string> = {
  circle_invited: (a) => `@${a.actor?.username ?? "someone"} invited you to a circle`,
  circle_accepted: (a) => `@${a.actor?.username ?? "someone"} joined your circle`,
  payment_reminder: (a) => `@${a.actor?.username ?? "someone"} is reminding you`,
  payment_sent: (a) => `You sent @${a.actor ? a.actor.username : "someone"}`,
  payment_received: (a) => (a.actor ? `@${a.actor.username} sent you` : a.note?.startsWith("Back from") ? "Back from savings" : "External deposit"),
  request_received: (a) => `@${a.actor?.username ?? "someone"} is requesting`,
  request_sent: (a) => `You requested from @${a.actor?.username ?? "someone"}`,
  request_paid: (a) => `@${a.actor?.username ?? "someone"} paid your request`,
  request_rejected: (a) => `@${a.actor?.username ?? "someone"} declined your request`,
  request_declined: (a) => `You declined @${a.actor?.username ?? "their"}'s request`,
  split_created: (a) => `@${a.actor?.username ?? "someone"} created a split`,
  split_paid: (a) => `@${a.actor?.username ?? "someone"} paid their share`,
  split_complete: () => "Split fully collected",
  offramp_completed: () => "Cash out completed",
  offramp_failed: () => "Cash out failed, tap to retry",
  circle_joined: (a) => `@${a.actor?.username ?? "someone"} added you to a circle`,
  goal_created: (a) => `@${a.actor?.username ?? "someone"} started a savings goal`,
  goal_target_reached: () => "Savings goal target reached",
  goal_withdrawal_requested: (a) =>
    `@${a.actor?.username ?? "someone"} requested to withdraw, needs your approval`,
  goal_withdrawn: (a) => `@${a.actor?.username ?? "someone"}'s goal was withdrawn`,
  savings_unlocked: (a) => `“${a.note ?? "Your lock"}” is open: you can take it out`,
  savings_goal_reached: (a) => `You reached your goal for “${a.note ?? "your target"}”`,
  money_due: (a) => `“${a.note ?? "A scheduled payment"}” is due`,
  auto_saved: (a) => `Saved into “${a.note ?? "your plan"}” for you`,
  auto_save_skipped: (a) => `“${a.note ?? "Your plan"}” is waiting: not enough money`,
  auto_save_ended: (a) => `Auto-save for “${a.note ?? "your plan"}” has finished`,
  auto_short_soon: (a) => `“${a.note ?? "Your plan"}” needs more money before its next turn`,
  auto_paused: (a) => `“${a.note ?? "Your plan"}” is paused after 3 missed turns`,
  invoice_received: (a) => `@${a.actor?.username ?? "someone"} sent you an invoice`,
  invoice_paid: (a) => `@${a.actor?.username ?? "someone"} paid your invoice`,
  invoice_declined: (a) => `@${a.actor?.username ?? "someone"} declined your invoice`,
};

/** Direction of value for the signed-in user: drives sign, colour and icon. */
const OUTGOING = new Set<ActivityItem["type"]>([
  "payment_sent",
  "request_received",
  "split_created",
  "offramp_completed",
  "offramp_failed",
]);

const NEUTRAL = new Set<ActivityItem["type"]>([
  "payment_reminder",
  "circle_invited",
  "circle_accepted",
  "request_sent",
  "request_rejected",
  "request_declined",
  "goal_created",
  "goal_target_reached",
  "goal_withdrawal_requested",
  "goal_withdrawn",
  "savings_unlocked",
  "savings_goal_reached",
  "money_due",
  "auto_saved",
  "auto_save_skipped",
  "auto_save_ended",
  "auto_short_soon",
  "auto_paused",
  "invoice_received",
  "invoice_declined",
]);

/** in / out / neutral from the signed-in user's side, for the details screen. */
export function activityDirection(type: ActivityItem["type"]): "in" | "out" | "neutral" {
  if (NEUTRAL.has(type)) return "neutral";
  return OUTGOING.has(type) ? "out" : "in";
}

const ACTIVITY_ICONS: Partial<Record<ActivityItem["type"], ReactNode>> = {
  circle_invited: <UserGroupIcon className="h-4 w-4" />,
  circle_accepted: <UserGroupIcon className="h-4 w-4" />,
  payment_reminder: <AlertCircleIcon className="h-4 w-4" />,
  payment_sent: <SendIcon className="h-4 w-4" />,
  payment_received: <ReceiveIcon className="h-4 w-4" />,
  request_received: <RequestIcon className="h-4 w-4" />,
  request_sent: <RequestIcon className="h-4 w-4" />,
  offramp_completed: <CashoutIcon className="h-4 w-4" />,
  offramp_failed: <AlertCircleIcon className="h-4 w-4" />,
  split_complete: <CheckCircleIcon className="h-4 w-4" />,
  circle_joined: <UserGroupIcon className="h-4 w-4" />,
  request_rejected: <AlertCircleIcon className="h-4 w-4" />,
  request_declined: <AlertCircleIcon className="h-4 w-4" />,
  goal_created: <TargetIcon className="h-4 w-4" />,
  goal_target_reached: <CheckCircleIcon className="h-4 w-4" />,
  goal_withdrawal_requested: <AlertCircleIcon className="h-4 w-4" />,
  goal_withdrawn: <TargetIcon className="h-4 w-4" />,
  savings_unlocked: <LockIcon className="h-4 w-4" />,
  savings_goal_reached: <CheckCircleIcon className="h-4 w-4" />,
  money_due: <AlertCircleIcon className="h-4 w-4" />,
  auto_saved: <CheckCircleIcon className="h-4 w-4" />,
  auto_save_skipped: <AlertCircleIcon className="h-4 w-4" />,
  auto_save_ended: <AlertCircleIcon className="h-4 w-4" />,
  auto_short_soon: <AlertCircleIcon className="h-4 w-4" />,
  auto_paused: <AlertCircleIcon className="h-4 w-4" />,
  invoice_received: <BanknoteIcon className="h-4 w-4" />,
  invoice_paid: <CheckCircleIcon className="h-4 w-4" />,
  invoice_declined: <AlertCircleIcon className="h-4 w-4" />,
};

const ICON_TONES: Partial<Record<ActivityItem["type"], string>> = {
  payment_received: "bg-pos-soft text-pos",
  split_complete: "bg-pos-soft text-pos",
  goal_target_reached: "bg-pos-soft text-pos",
  offramp_failed: "bg-neg-soft text-neg",
  request_received: "bg-accent-soft text-accent",
  request_sent: "bg-accent-soft text-accent",
  circle_joined: "bg-accent-soft text-accent",
  goal_withdrawal_requested: "bg-warn-soft text-warn",
  payment_reminder: "bg-warn-soft text-warn",
};

/** Shared row: avatar or tinted icon, label, note + time, signed amount. */
export default function ActivityRow({ item }: { item: ActivityItem }) {
  const outgoing = OUTGOING.has(item.type);
  const neutral = NEUTRAL.has(item.type);
  const icon = ACTIVITY_ICONS[item.type];
  const showIcon = Boolean(icon) || !item.actor;

  return (
    <div className="flex items-center gap-3">
      {showIcon ? (
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            ICON_TONES[item.type] ?? "bg-surface-2 text-ink-soft"
          }`}
        >
          {icon ?? <BanknoteIcon className="h-4 w-4" />}
        </div>
      ) : (
        <Avatar username={item.actor!.username} avatarUrl={item.actor!.avatar_url} />
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">
          {ACTIVITY_LABELS[item.type](item)}
        </p>
        <p className="truncate text-xs text-ink-mute">
          {item.note ? `“${item.note}” · ` : ""}
          {relativeTime(item.created_at)}
        </p>
      </div>

      {item.amount_usdc != null && (
        <p
          className={`amount shrink-0 text-sm font-bold ${
            neutral ? "text-ink-mute" : outgoing ? "text-ink" : "text-pos"
          }`}
        >
          {neutral ? "" : outgoing ? "−" : "+"}
          {formatUSDC(item.amount_usdc)}
        </p>
      )}
    </div>
  );
}
