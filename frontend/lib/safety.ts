export interface Warning {
  text: string;
  /** Other people's experience of them, not just a guess. */
  strong: boolean;
}

export interface Safety {
  /** You have paid each other before, or share a circle. */
  known: boolean;
  warnings: Warning[];
}

/** How a name reads at a glance, so "bay0" and "bayo" come out the same. */
export const looksLike = (name: string) =>
  name.toLowerCase().replace(/[_.]/g, "").replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/[1il]/g, "l").replace(/5/g, "s");

/** One letter added, dropped or changed, or two neighbours swapped. */
export function oneApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

/** The name among `familiar` that `name` could be mistaken for, if any. */
export function imitates(name: string, familiar: string[]): string | null {
  const read = looksLike(name);
  return familiar.find((f) => f !== name && (looksLike(f) === read || (name.length >= 4 && oneApart(f, name)))) ?? null;
}
