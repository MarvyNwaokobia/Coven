/** Adds up a seller's payments. No imports: shared and easy to test. */

export function salesTotals(sales: { at: string; amount: number; from: string }[], now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sum = (list: typeof sales) => Math.round(list.reduce((n, s) => n + s.amount, 0) * 1e6) / 1e6;
  const today = sales.filter((s) => Date.parse(s.at) >= start);
  return {
    today: sum(today),
    todayCount: today.length,
    month: sum(sales),
    monthCount: sales.length,
    customers: new Set(sales.map((s) => s.from)).size,
  };
}

/** The first moment of this month on this device's calendar. */
export const monthStart = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
