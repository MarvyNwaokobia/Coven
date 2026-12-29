"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, Input } from "@/components/ui";
import { findAnswer, looksSecret, STARTERS } from "@/lib/help";
import { HELP_ANSWERS } from "@/lib/help-answers";
import { NETWORK } from "@/lib/network";

type Turn = { you: string; reply: string; related: string[]; unsure: boolean };

const NO_ANSWER = "I don't have an answer for that yet. You can reach a person below.";
const UNSURE = "I'm not sure which you mean. Is it one of these?";
const SECRET = "Please don't type your PIN or codes anywhere but the PIN screen. Nobody at Coven will ask for them. If you shared one, change your PIN under Settings, then Wallet and PIN.";

/** The help bot: written answers in the shape of a chat. Nothing typed here is sent or saved. */
export default function HelpChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [all, setAll] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  function ask(text: string) {
    const you = text.trim();
    if (!you) return;
    const secret = looksSecret(you);
    const found = findAnswer(you, NETWORK === "testnet");
    setTurns((t) => [
      ...t,
      {
        // A secret is not echoed back onto the screen.
        you: secret ? "••••" : you,
        reply: secret ? SECRET : (found.answer?.a ?? (found.related.length ? UNSURE : NO_ANSWER)),
        unsure: !secret && !found.answer,
        related: secret ? [] : found.related.map((r) => r.q),
      },
    ]);
    setQuestion("");
    setAll(false);
    // Put the keyboard away so the answer can be read.
    (document.activeElement as HTMLElement | null)?.blur();
  }

  const every = HELP_ANSWERS.filter((h) => !h.only || NETWORK === "testnet").map((h) => h.q);
  const chips = all ? every : turns.length ? turns[turns.length - 1].related : STARTERS;

  return (
    <Card className="space-y-3">
      <div>
        <p className="text-sm font-bold text-ink">Ask a question</p>
        <p className="text-xs text-ink-mute">An automatic helper with ready answers. It cannot see your account or move money.</p>
      </div>

      {turns.length > 0 && (
        <ul className="space-y-2.5" aria-live="polite">
          {turns.map((t, i) => (
            <li key={i} className="space-y-2">
              <p className="ml-auto w-fit max-w-[88%] break-words rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 text-sm text-white">{t.you}</p>
              <p className="w-fit max-w-[88%] whitespace-pre-line rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2.5 text-sm text-ink">{t.reply}</p>
            </li>
          ))}
        </ul>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {!all && turns.length > 0 && !turns[turns.length - 1].unsure && <span className="w-full text-xs font-semibold text-ink-mute">You might also mean</span>}
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => ask(c)}
              className="min-h-9 cursor-pointer rounded-full border border-line px-3.5 py-1.5 text-left text-xs font-semibold text-ink-soft hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setAll((v) => !v)}
        aria-expanded={all}
        className="min-h-9 cursor-pointer text-xs font-bold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {all ? "Show fewer" : `See all ${every.length} questions`}
      </button>
      <div ref={end} />

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <Input data-enter="submit" aria-label="Your question" placeholder="Type your question" value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} />
        <Button type="submit" size="md" fullWidth disabled={!question.trim()}>
          {question.trim() ? "Ask" : "Type or tap a question"}
        </Button>
      </form>
    </Card>
  );
}
