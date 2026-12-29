/** Who you tend to pay at this time of day. No imports: shared and easy to test. */

const DAY = 86_400_000;
const WINDOW_HOURS = 2;

/**
 * People paid at least twice within two hours of this time of day, over the last 90 days, the most
 * often first. `offset` is what Date.getTimezoneOffset() says on the payer's phone.
 */
export function usualNow(payments: { to: string; at: string }[], now: number, offset: number, most = 3): string[] {
  const hourOf = (time: number) => ((time - offset * 60_000) % DAY) / 3_600_000;
  const current = hourOf(now);
  const times = new Map<string, number>();
  for (const p of payments) {
    const at = Date.parse(p.at);
    if (Number.isNaN(at) || now - at > 90 * DAY || at > now) continue;
    const apart = Math.abs(hourOf(at) - current);
    if (Math.min(apart, 24 - apart) <= WINDOW_HOURS) times.set(p.to, (times.get(p.to) ?? 0) + 1);
  }
  return [...times]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([to]) => to);
}
