/**
 * Short money tips, one a day. Written for Coven, so none of them is attributed to anyone.
 * Keep each under 40 characters so it fits one line on a phone.
 */
export const MONEY_QUOTES = [
  "Save first, then spend.",
  "Small savings add up.",
  "Give every dollar a job.",
  "An emergency fund buys calm.",
  "Wealth is what you keep.",
  "Wait a day before a big buy.",
  "A goal needs a date.",
  "Track it, and you will see it.",
  "Help family from a plan.",
  "Earn more? Save more first.",
  "Cheap bought twice is not cheap.",
  "You only need to start.",
  "Borrow slowly, repay quickly.",
  "Celebrate progress.",
];

/** The same tip all day on this device, a different one tomorrow. */
export function quoteOfTheDay(now = new Date()): string {
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
  return MONEY_QUOTES[day % MONEY_QUOTES.length];
}
