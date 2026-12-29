/** Picks the written answer closest to what someone typed. No AI, and nothing leaves the device. */
import { HELP_ANSWERS, type HelpAnswer } from "@/lib/help-answers";

const SKIP = new Set(
  "a an and are am be been but by can could did do does for from get got had has have how i if in is it its me my of on or so some that the then there they this to was we what when where who why will with would you your please hello hi want need".split(" ")
);

/** Lower-cased words with common endings removed, so "requests" and "requesting" match "request". */
export function terms(text: string): string[] {
  return (text.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 1 && !SKIP.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w));
}

export type Found = { answer: HelpAnswer | null; related: HelpAnswer[] };

export function findAnswer(question: string, testnet: boolean): Found {
  const answers = HELP_ANSWERS.filter((h) => !h.only || testnet);
  const docs = answers.map((h) => ({ h, title: new Set(terms(h.q)), all: new Set(terms(`${h.q} ${h.words}`)) }));
  const asked = [...new Set(terms(question))];
  // A rare word says more about what is meant than a common one.
  const weight = (w: string) => Math.log(1 + docs.length / (1 + docs.filter((d) => d.all.has(w)).length));
  const ranked = docs
    .map((d) => ({ h: d.h, score: asked.reduce((n, w) => n + (d.all.has(w) ? weight(w) * (d.title.has(w) ? 1.6 : 1) : 0), 0) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  const exact = answers.find((h) => h.q.toLowerCase() === question.trim().toLowerCase());
  const best = exact ?? (ranked[0]?.score >= 2 ? ranked[0].h : null);
  return { answer: best, related: ranked.filter((r) => r.h !== best).slice(0, best ? 2 : 3).map((r) => r.h) };
}

/** Something that looks like a PIN or a one-time code, which nobody should type. */
export const looksSecret = (text: string) => /\b(pin|code|otp|password)\b\D{0,12}\b\d{4,8}\b/i.test(text);

export const STARTERS = ["wrong-person", "pin", "failed", "stranger"].map((id) => HELP_ANSWERS.find((h) => h.id === id)!.q);
