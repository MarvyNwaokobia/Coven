/** Plain advice worked out from the month's own figures. No imports, and nothing is sent anywhere. */

/** Text with amounts kept as numbers, so the screen can hide them. */
export type Words = (string | number)[];

export interface Advice {
  tone: "good" | "watch" | "next";
  title: string;
  detail: Words;
  /** What tapping it does. */
  action?: "sort" | "limit" | "save";
  category?: string;
}

export interface AdviceInput {
  current: boolean;
  lastMonth: string;
  spent: number;
  /** Spent over the same days of last month; 0 when there is nothing to compare. */
  spentBefore: number;
  moneyIn: number;
  /** What came in, less what left the wallet. */
  kept: number;
  categories: { id: string; label: string; amount: number; before: number }[];
  limits: { category: string; label: string; level: "ok" | "near" | "over"; over: number; left: number; perDay: number }[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** What went well, what to watch and what to do next, the most pressing first in each. */
export function adviceFor(m: AdviceInput): Advice[] {
  const good: Advice[] = [];
  const watch: Advice[] = [];
  const next: Advice[] = [];
  const when = m.current ? `this time in ${m.lastMonth}` : m.lastMonth;

  // Those already over come first.
  for (const l of [...m.limits].sort((a, b) => Number(b.level === "over") - Number(a.level === "over"))) {
    if (l.level === "over") watch.push({ tone: "watch", title: `${l.label} is over its limit`, detail: ["By ", l.over, m.current ? ". Hold off where you can, or add room for this month." : "."] });
    else if (l.level === "near" && m.current) watch.push({ tone: "watch", title: `${l.label} is nearly used up`, detail: [l.left, " left, which is about ", l.perDay, " a day."] });
  }
  if (m.kept < 0 && m.moneyIn > 0) watch.push({ tone: "watch", title: "More went out than came in", detail: ["By ", round(-m.kept), " this month."] });

  const change = round(m.spent - m.spentBefore);
  if (m.spentBefore && change <= -1) good.push({ tone: "good", title: "You are spending less", detail: [-change, ` less than ${when}.`] });
  if (m.spentBefore && change >= 1 && change >= m.spentBefore * 0.1) watch.push({ tone: "watch", title: "You are spending more", detail: [change, ` more than ${when}.`] });

  if (m.moneyIn > 0 && m.kept >= m.moneyIn * 0.2) good.push({ tone: "good", title: `You kept ${Math.round((m.kept / m.moneyIn) * 100)}% of your money`, detail: [round(m.kept), " of the ", m.moneyIn, " that came in."] });
  if (m.limits.length && m.limits.every((l) => l.level === "ok")) good.push({ tone: "good", title: "Inside every limit", detail: ["Nothing is close to the line."] });

  // The category that moved the most each way, if it moved enough to matter.
  const moved = m.categories
    .filter((c) => c.id !== "none" && c.before > 0)
    .map((c) => ({ ...c, by: round(c.amount - c.before) }))
    .filter((c) => Math.abs(c.by) >= 1 && Math.abs(c.by) >= c.before * 0.2);
  const down = moved.filter((c) => c.by < 0).sort((a, b) => a.by - b.by)[0];
  const up = moved.filter((c) => c.by > 0).sort((a, b) => b.by - a.by)[0];
  if (down) good.push({ tone: "good", title: `${down.label} is down`, detail: [-down.by, ` less on it than ${when}.`] });
  if (up) watch.push({ tone: "watch", title: `${up.label} is up`, detail: [up.by, ` more on it than ${when}.`] });

  const unsorted = m.categories.find((c) => c.id === "none" && c.amount > 0);
  if (unsorted) next.push({ tone: "next", title: "Say what your spending was for", detail: [unsorted.amount, " is not sorted yet, so your charts cannot explain it."], action: "sort" });
  const biggest = m.categories.filter((c) => c.id !== "none" && c.id !== "other" && c.amount > 0 && !m.limits.some((l) => l.category === c.id)).sort((a, b) => b.amount - a.amount)[0];
  if (biggest && m.current) next.push({ tone: "next", title: `Set a limit for ${biggest.label}`, detail: [biggest.amount, " has gone on it this month. A limit warns you early."], action: "limit", category: biggest.id });
  if (m.current && m.kept >= 5) next.push({ tone: "next", title: "Put some of it away", detail: ["Moving even a tenth, ", round(m.kept / 10), ", into Savings keeps it from being spent."], action: "save" });

  return [...watch.slice(0, 3), ...good.slice(0, 3), ...next.slice(0, 2)];
}
