import { declineReason } from "@/lib/decline";
import { formatUSDC } from "@/lib/format";
import type { ActivityItem } from "@/lib/types";

type ActivityRow = Omit<ActivityItem, "actor"> & { actor?: { username: string } | null };

/**
 * Turns a raw activity row into a {title, body} notification. Most types'
 * actor_id already IS the counterparty - the one exception is
 * payment_sent, whose actor_id is the sender themselves (self), so the
 * caller resolves the real recipient separately and passes it in.
 */
export function toNotification(a: ActivityRow, counterpartyUsername?: string | null) {
  const who = counterpartyUsername ?? a.actor?.username ?? null;
  const amount = a.amount_usdc != null ? formatUSDC(a.amount_usdc) : null;

  const reason = declineReason(a.note);
  const why = reason ? `. Reason: “${reason}”` : "";

  const map: Record<ActivityItem["type"], { title: string; body: string }> = {
    payment_sent: {
      title: "Payment sent",
      body: who ? `You sent @${who} ${amount ?? ""}`.trim() : `You sent ${amount ?? "a payment"}`,
    },
    payment_received: {
      title: "Payment received",
      body: who ? `@${who} sent you ${amount ?? ""}`.trim() : `You received ${amount ?? "a payment"}`,
    },
    request_received: {
      title: "Payment requested",
      body: `@${who ?? "Someone"} is requesting ${amount ?? "a payment"}${a.note ? ` - “${a.note}”` : ""}`,
    },
    request_sent: {
      title: "Request sent",
      body: `You requested ${amount ?? "a payment"} from @${who ?? "someone"}${a.note ? ` - “${a.note}”` : ""}`,
    },
    request_paid: {
      title: "Request paid",
      body: a.note?.startsWith("Part payment")
        ? `@${who ?? "Someone"} paid ${amount ?? "part"} of your request. ${a.note.replace("Part payment, ", "")}`
        : `@${who ?? "Someone"} paid your request${amount ? ` (${amount})` : ""}`,
    },
    request_rejected: {
      title: "Request declined",
      body: `@${who ?? "Someone"} declined your request${amount ? ` for ${amount}` : ""}${why}`,
    },
    request_declined: {
      title: "Request declined",
      body: `You declined @${who ?? "their"} request${amount ? ` for ${amount}` : ""}${why}`,
    },
    circle_invited: {
      title: "Circle invitation",
      body: `@${who ?? "Someone"} invited you to join ${a.note ?? "a circle"}`,
    },
    circle_accepted: {
      title: "Invitation accepted",
      body: `@${who ?? "Someone"} joined ${a.note ?? "your circle"}`,
    },
    payment_reminder: {
      title: "Reminder",
      body: `@${who ?? "Someone"} is reminding you about ${amount ?? "a payment"}${a.note ? ` - “${a.note}”` : ""}`,
    },
    split_created: {
      title: "New bill split",
      body: `@${who ?? "Someone"} created a split${amount ? ` - your share is ${amount}` : ""}`,
    },
    split_paid: {
      title: "Split payment",
      body: `@${who ?? "Someone"} paid their share${amount ? ` (${amount})` : ""}`,
    },
    split_complete: {
      title: "Split complete",
      body: `A bill split was fully collected${amount ? ` - ${amount} total` : ""}`,
    },
    offramp_completed: {
      title: "Cash out completed",
      body: `Your cash out${amount ? ` of ${amount}` : ""} has landed in your bank account`,
    },
    offramp_failed: {
      title: "Cash out failed",
      body: "Your cash out failed - tap to retry",
    },
    circle_joined: {
      title: "Added to a circle",
      body: `@${who ?? "Someone"} added you to a circle`,
    },
    goal_created: {
      title: "New savings goal",
      body: `@${who ?? "Someone"} started a savings goal${a.note ? ` - “${a.note}”` : ""}`,
    },
    goal_target_reached: {
      title: "Goal target reached 🎉",
      body: a.note ? `“${a.note}” has hit its target` : "A savings goal hit its target",
    },
    goal_withdrawal_requested: {
      title: "Withdrawal needs your approval",
      body: `@${who ?? "Someone"} requested to withdraw${amount ? ` ${amount}` : ""} - approve to release it`,
    },
    savings_unlocked: {
      title: "Your lock is open",
      body: `“${a.note ?? "Your lock"}” can be taken out now${amount ? ` (${amount})` : ""}`,
    },
    savings_goal_reached: {
      title: "Goal reached 🎉",
      body: `You've saved your goal for “${a.note ?? "your target"}”`,
    },
    money_due: {
      title: "Money due",
      body: `“${a.note ?? "A scheduled payment"}” is due${amount ? ` (${amount})` : ""}. Nothing is sent until you confirm.`,
    },
    auto_saved: {
      title: "Saved for you",
      body: `${amount ?? "Money"} went into “${a.note ?? "your plan"}”`,
    },
    auto_save_skipped: {
      title: "Waiting for money",
      body: `There isn't ${amount ?? "enough"} for “${a.note ?? "your plan"}” yet. Add money, change the amount, skip it or pause.`,
    },
    invoice_received: {
      title: "New invoice",
      body: `You have an invoice${amount ? ` for ${amount}` : ""}. Open it to see what it is for.`,
    },
    invoice_paid: {
      title: "Invoice paid",
      body: `Your invoice${amount ? ` for ${amount}` : ""} was paid`,
    },
    invoice_declined: {
      title: "Invoice declined",
      body: `Your invoice${amount ? ` for ${amount}` : ""} was declined${a.note ? `: “${a.note}”` : ""}`,
    },
    auto_short_soon: {
      title: "Not enough for the next one",
      body: `“${a.note ?? "Your plan"}” needs ${amount ?? "more money"}${amount ? " more" : ""} before its next turn`,
    },
    auto_paused: {
      title: "Paused",
      body: `“${a.note ?? "Your plan"}” missed 3 turns in a row, so it is paused. Resume, lower the amount or stop it.`,
    },
    auto_save_ended: {
      title: "Auto-save finished",
      body: `Auto-save into “${a.note ?? "your plan"}” has ended. You can set it up again.`,
    },
    goal_withdrawn: {
      title: "Goal withdrawn",
      body: `A savings goal was withdrawn${amount ? ` (${amount})` : ""}`,
    },
  };

  return map[a.type] ?? { title: "Notification", body: a.note ?? "" };
}

/**
 * Where tapping a notification should go. Goal and split activity references the goal/split row, so
 * the caller passes the owning circle id (looked up in bulk) for those types.
 */
export function notificationHref(a: ActivityRow, circleId?: string | null): string | null {
  switch (a.type) {
    case "payment_sent":
    case "payment_received":
    case "request_sent":
    case "request_paid":
    case "request_rejected":
    case "request_declined":
      return "/history";
    case "request_received":
      return "/owed?you";
    case "savings_unlocked":
    case "savings_goal_reached":
    case "auto_saved":
    case "auto_save_ended":
      return "/savings";
    case "auto_save_skipped":
    case "auto_short_soon":
    case "auto_paused":
      return "/plans";
    case "money_due":
      return "/scheduled";
    case "invoice_received":
    case "invoice_paid":
    case "invoice_declined":
      return a.reference_id ? `/invoices/${a.reference_id}` : "/invoices";
    case "circle_invited":
      return "/circles";
    case "circle_accepted":
      return a.reference_id ? `/circles/${a.reference_id}` : "/circles";
    case "payment_reminder":
      return "/owed?you";
    case "offramp_completed":
    case "offramp_failed":
      return "/cashout";
    case "circle_joined":
      return a.reference_id ? `/circles/${a.reference_id}` : "/circles";
    case "goal_created":
    case "goal_target_reached":
    case "goal_withdrawal_requested":
    case "goal_withdrawn":
    case "split_created":
    case "split_paid":
    case "split_complete":
      return circleId ? `/circles/${circleId}` : "/circles";
    default:
      return null;
  }
}
