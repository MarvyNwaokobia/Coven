/** Autocorrect for Coven's keyboard. Everything here works on the phone; nothing typed is sent anywhere. */

/** Each known word and how common it is: a lower number is a more common word. */
export type Words = Map<string, number>;

/** Words people type here that an English list lacks, or holds only capitalised: left alone. */
const LOCAL = "abeg aso ajo airtime coven crypto danfo dey ebi egusi esusu fufu garri jollof kobo naira nepa oga okada owambe oya sef sha suya una usdc wahala wetin biko chai ehen gele iya keke owo agbada iro buba sallah eid ramadan easter xmas pls plz bro sis bestie fam lol ok meds gonna wanna gotta".split(" ");

/** Slips that are fixed by name, including ones that happen to spell another word. */
const FIXED: Record<string, string> = {
  i: "I", im: "I'm", ive: "I've", dont: "don't", cant: "can't", wont: "won't", isnt: "isn't", didnt: "didn't",
  doesnt: "doesn't", wasnt: "wasn't", youre: "you're", thats: "that's", whats: "what's", teh: "the", recieve: "receive", tommorow: "tomorrow", tommorrow: "tomorrow",
};

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const AT = new Map(ROWS.flatMap((row, y) => [...row].map((letter, x) => [letter, [x + y * 0.5, y]] as const)));
const neighbours = (a: string, b: string) => {
  const [p, q] = [AT.get(a), AT.get(b)];
  return Boolean(p && q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1);
};

let loading: Promise<Words> | undefined;

/** The word list, fetched the first time the keyboard needs it. */
export function loadWords(): Promise<Words> {
  loading ??= Promise.all([
    import("wordlist-english/english-words-10.json"),
    import("wordlist-english/english-words-20.json"),
    import("wordlist-english/english-words-35.json"),
  ]).then((lists) => wordsFrom(lists.map((l) => l.default as string[])));
  return loading;
}

export function wordsFrom(lists: string[][]): Words {
  const words: Words = new Map();
  lists.forEach((list, tier) => list.forEach((w) => words.has(w) || words.set(w, tier)));
  LOCAL.forEach((w) => words.set(w, 0));
  return words;
}

/** The word being typed just before the cursor. */
export function wordBefore(value: string, caret = value.length): string {
  return /[A-Za-z']*$/.exec(value.slice(0, caret))![0];
}

/** Known words one slip away from `word`, likeliest first. `sure` ones are safe to apply unasked. */
function near(word: string, words: Words): { word: string; score: number; sure: boolean }[] {
  const found = new Map<string, { score: number; sure: boolean }>();
  const offer = (candidate: string, cost: number, sure: boolean) => {
    const tier = words.get(candidate);
    if (tier === undefined || candidate === word) return;
    const score = tier * 3 + cost;
    if (score < (found.get(candidate)?.score ?? Infinity)) found.set(candidate, { score, sure });
  };
  const letters = "abcdefghijklmnopqrstuvwxyz'";
  for (let i = 0; i <= word.length; i++) {
    const [head, tail] = [word.slice(0, i), word.slice(i)];
    if (tail.length > 1) offer(head + tail[1] + tail[0] + tail.slice(2), 0, true);
    // A letter typed twice, or one too many.
    if (tail) offer(head + tail.slice(1), tail[0] === word[i - 1] || tail[0] === tail[1] ? 1 : 3, true);
    for (const c of letters) {
      // A letter left out; a doubled one is the usual case.
      offer(head + c + tail, c === "'" || c === word[i - 1] || c === tail[0] ? 1 : 3, true);
      // A wrong letter. Only a neighbouring key is likely enough to change unasked.
      if (tail) offer(head + c + tail.slice(1), neighbours(c, tail[0]) ? 2 : 7, neighbours(c, tail[0]));
    }
  }
  return [...found].map(([w, rest]) => ({ word: w, ...rest })).sort((a, b) => a.score - b.score);
}

/** Puts the capital back if the typed word had one. */
const like = (typed: string, word: string) => (/^[A-Z]/.test(typed) ? word[0].toUpperCase() + word.slice(1) : word);

/** Whether a word starting at `index` of `value` opens a sentence. */
const opens = (value: string, index: number) => /(^|[.!?]\s+)$/.test(value.slice(0, index));

/**
 * What the word before the cursor should become when it is finished, or null to leave it. A capital
 * in the middle of a sentence is taken to be a name, and short or unusual words are left as typed.
 */
export function correction(value: string, caret: number, words: Words, kept: ReadonlySet<string> = new Set()): string | null {
  const typed = wordBefore(value, caret);
  const lower = typed.toLowerCase();
  if (!typed || kept.has(lower) || /[0-9@_$#/.-]$/.test(value.slice(0, caret - typed.length))) return null;
  if (FIXED[lower]) {
    const fixed = like(typed, FIXED[lower]);
    return fixed === typed ? null : fixed;
  }
  // "month's" is as good as "month".
  if (typed.length < 3 || words.has(lower) || words.has(typed) || words.has(lower.replace(/'s$/, "")) || /[A-Z]/.test(typed.slice(1))) return null;
  if (/^[A-Z]/.test(typed) && !opens(value, caret - typed.length)) return null;
  const best = near(lower, words)[0];
  return best?.sure ? like(typed, best.word) : null;
}

/** Up to three choices to show above the keys: what was typed, then what it might have meant. */
export function suggestions(value: string, caret: number, words: Words): string[] {
  const typed = wordBefore(value, caret);
  if (typed.length < 2) return [];
  const lower = typed.toLowerCase();
  const fixed = FIXED[lower];
  // While a word is half typed, the common words it could be the start of are the useful ones.
  const starts: string[] = [];
  for (const [word, tier] of words) {
    if (tier === 0 && word.length > lower.length && word.startsWith(lower)) starts.push(word);
  }
  starts.sort((a, b) => a.length - b.length);
  const meant = words.has(lower) ? [] : near(lower, words).slice(0, 2).map((n) => n.word);
  const offered = [...(fixed ? [fixed] : []), ...meant, ...starts].map((w) => like(typed, w));
  return [...new Set([typed, ...offered])].slice(0, 3);
}
