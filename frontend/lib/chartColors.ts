/** Each category and account keeps its colour, whatever it ranks this month. */
const CATEGORY_SERIES: Record<string, number> = { transport: 1, food: 2, family: 3, bills: 4, shopping: 5, health: 6, rent: 7, school: 8 };

export const NEUTRAL = "var(--color-ink-mute)";

export const categoryColor = (id: string) => (CATEGORY_SERIES[id] ? `var(--series-${CATEGORY_SERIES[id]})` : id === "none" ? "var(--color-line-strong)" : NEUTRAL);

/** Main first, then accounts in the order they were made. Past eight they share the neutral. */
export function accountColor(accounts: string[], name: string) {
  const i = accounts.indexOf(name);
  // Main is the wallet itself, so it wears the theme's own colour.
  if (name === "Main") return "var(--color-accent)";
  return i >= 0 && i < 8 ? `var(--series-${i + 1})` : NEUTRAL;
}
