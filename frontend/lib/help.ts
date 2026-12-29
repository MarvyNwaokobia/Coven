/** Picks the written answer closest to what someone typed. No AI, and nothing leaves the device. */
import { HELP_ANSWERS, type HelpAnswer } from "@/lib/help-answers";

const SKIP = new Set(
  "a an and are am be been but by can could did do does for from get got had has have how i if in is it its me my of on or so some that the then there they this to was we what when where who why will with would you your please hello hi want need work use give someone something".split(" ")
);
/** Different words for the same thing. */
const SAME: Record<string, string> = { paid: "pay", payment: "pay", sent: "send", transfer: "send", owes: "owe", owing: "owe", forgotten: "forgot", password: "pin", passcode: "pin", group: "circle", exit: "leave", receipt: "statement", proof: "statement", collect: "request", refuse: "decline", reject: "decline", quit: "leave", scammer: "scam", fraudster: "fraud", dup: "scam", logout: "signout", pasword: "pin", invoice: "request" };

/** Lower-cased words with common endings removed, so "requests" and "requesting" match "request". */
export function terms(text: string): string[] {
  const tidy = text
    .toLowerCase()
    .replace(/['’]/g, "")
    // "not working" says something is broken; "how does it work" does not.
    .replace(/\b(not|isnt|wont|doesnt|stopped) work(ing)?\b/g, " broken ")
    // Money sent to the person asking is money received.
    .replace(/\bsend(ing)? me( some)? money\b/g, " receive money ")
    .replace(/\b(log|sign)(ging|ing)? ?out\b/g, " signout ")
    .replace(/\bget(ting)? paid\b/g, " receive money ")
    .replace(/\b(got|received|have) a (money )?request\b/g, " pay decline request ")
    // Sending a request is requesting, not sending money.
    .replace(/\b(send|make|create)(ing)? (a |an |the )?(money )?request/g, " request ");
  return (tidy.match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 1 && !SKIP.has(w))
    .map((w) => SAME[w] ?? w)
    .map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w))
    // The letter doubled before an ending goes too: "scamm" from "scammed".
    .map((w) => (w.length > 3 ? w.replace(/([bdgmnprt])\1$/, "$1") : w))
    .map((w) => SAME[w] ?? (w.length > 3 ? w.replace(/e$/, "") : w));
}

/** Whether two words differ by one wrong, missing, extra or swapped letter. */
function oneSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: number, y: number) => a.slice(x) === b.slice(y);
  return rest(i + 1, i + 1) || rest(i + 1, i) || rest(i, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(i + 2, i + 2));
}

/** A greeting or thanks is answered as one. */
export function smallTalk(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/[!.,?]+$/, "");
  if (/^(hi+|hey+|hello+|good (morning|afternoon|evening)|how far|how are you)( there)?$/.test(t)) return "Hello! What do you need help with?";
  if (/^(thanks?|thank you|thx|ok|okay|alright|nice|great|cool)( (so much|very much))?$/.test(t)) return "You're welcome. Ask me anything else.";
  return null;
}

export type Found = { answer: HelpAnswer | null; related: HelpAnswer[] };

export function findAnswer(question: string, testnet: boolean): Found {
  const answers = HELP_ANSWERS.filter((h) => !h.only || testnet);
  const docs = answers.map((h) => {
    const phrases = [h.q, ...(h.asks ?? [])].map((p) => new Set(terms(p)));
    return { h, phrases, all: new Set([...phrases.flatMap((p) => [...p]), ...terms(h.words)]) };
  });
  const known = new Set(docs.flatMap((d) => [...d.all]));
  // A slip of the thumb still finds its word.
  const asked = [...new Set(terms(question).map((w) => (known.has(w) || w.length < 4 ? w : ([...known].find((k) => oneSlip(w, k)) ?? w))))];
  // A rare word says more about what is meant than a common one.
  const weight = (w: string) => Math.log(1 + docs.length / (1 + docs.filter((d) => d.all.has(w)).length));
  const total = (list: string[]) => list.reduce((n, w) => n + weight(w), 0);
  // How alike two questions are, 0 to 1.
  const alike = (phrase: Set<string>) => {
    const shared = asked.filter((w) => phrase.has(w));
    return shared.length ? total(shared) / Math.sqrt(total(asked) * total([...phrase])) : 0;
  };
  const ranked = docs
    .map((d) => {
      const covered = asked.length ? total(asked.filter((w) => d.all.has(w))) / total(asked) : 0;
      return { h: d.h, score: Math.max(...d.phrases.map(alike)) + 0.3 * covered };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  const exact = answers.find((h) => h.q.toLowerCase() === question.trim().toLowerCase());
  // A confident answer is well ahead of the next one. Otherwise it is better to ask than to guess.
  const [top = 0, second = 0] = ranked.map((r) => r.score);
  const best = exact ?? (top >= 1.15 || (top >= 0.7 && top - second >= 0.1) ? ranked[0].h : null);
  // Only near misses are worth offering.
  const near = ranked.filter((r) => r.h !== best && r.score >= Math.max(top * 0.6, 0.35));
  return { answer: best, related: near.slice(0, best ? 2 : 3).map((r) => r.h) };
}

/** Something that looks like a PIN or a one-time code, which nobody should type. */
export const looksSecret = (text: string) => /\b(pin|code|otp|password)\b\D{0,12}\b\d{4,8}\b/i.test(text);

export const STARTERS = ["failed", "wrong-person", "scammed", "pin", "request"].map((id) => HELP_ANSWERS.find((h) => h.id === id)!.q);
