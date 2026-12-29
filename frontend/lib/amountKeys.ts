/**
 * What an amount becomes when a number pad key is pressed with the cursor at start..end.
 * Returns the unchanged amount when the key would not make a valid one.
 */
export function pressKey(value: string, key: string, start = value.length, end = value.length): { value: string; caret: number } {
  const same = { value, caret: end };
  if (key === "clear") return { value: "", caret: 0 };
  if (key === "back") {
    const from = start === end ? Math.max(0, start - 1) : start;
    return { value: value.slice(0, from) + value.slice(end), caret: from };
  }
  if (key === "." && (value.slice(0, start) + value.slice(end)).includes(".")) return same;
  const added = key === "." && start === 0 ? "0." : key;
  let next = value.slice(0, start) + added + value.slice(end);
  let caret = start + added.length;
  // "05" means 5: a digit typed after a lone leading zero takes its place.
  if (/^0\d/.test(next)) {
    next = next.slice(1);
    caret = Math.max(0, caret - 1);
  }
  // USDC has six decimal places; anything finer cannot be sent.
  if ((next.split(".")[1]?.length ?? 0) > 6) return same;
  return { value: next, caret };
}

/** The same for ordinary text, as typed on the search keyboard. */
export function typeKey(value: string, key: string, start = value.length, end = value.length): { value: string; caret: number } {
  if (key === "clear") return { value: "", caret: 0 };
  if (key === "back") {
    const from = start === end ? Math.max(0, start - 1) : start;
    return { value: value.slice(0, from) + value.slice(end), caret: from };
  }
  return { value: value.slice(0, start) + key + value.slice(end), caret: start + key.length };
}

/** Sent when the amount on screen is tapped, to bring the keys back. */
export const OPEN_AMOUNT_PAD = "coven:amount";
