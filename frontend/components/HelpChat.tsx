"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ContactButtons from "@/components/ContactButtons";
import { CovenMark } from "@/components/Icons";
import { Card, Input } from "@/components/ui";
import { findAnswer, looksSecret, smallTalk, STARTERS } from "@/lib/help";
import { HELP_ANSWERS, LINKS, NEEDS_PERSON, TOPICS } from "@/lib/help-answers";
import { NETWORK } from "@/lib/network";

type Turn = { you: string; reply: string; related: string[]; link?: [string, string]; person: boolean };

const UNSURE = "I'm not sure which you mean. Is it one of these?";
const NO_ANSWER = "I don't have an answer for that. Try other words, pick a topic below, or ask a person.";
const SECRET = "Please don't type your PIN or codes anywhere but the PIN screen. Nobody at Coven will ask for them. If you shared one, change your PIN under Settings, then Wallet and PIN.";

const CHIP =
  "min-h-10 cursor-pointer rounded-full border border-line bg-surface px-4 py-2 text-left text-[0.8125rem] font-semibold text-ink transition-colors duration-200 hover:border-accent active:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const BOT = "w-fit max-w-[90%] whitespace-pre-line rounded-2xl rounded-tl-md bg-surface-2 px-4 py-3 text-sm leading-relaxed text-ink";

/** The help bot: written answers in the shape of a chat. Nothing typed here is sent or saved. */
export default function HelpChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const latest = useRef<HTMLLIElement>(null);
  const testnet = NETWORK === "testnet";

  // Show a new answer from its question down.
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [turns]);

  function ask(text: string) {
    const you = text.trim();
    if (!you) return;
    const secret = looksSecret(you);
    const hello = secret ? null : smallTalk(you);
    const found = secret || hello ? null : findAnswer(you, testnet);
    const id = found?.answer?.id;
    const related = found?.related.map((r) => r.q) ?? [];
    setTurns((t) => [
      ...t,
      {
        // A secret is not echoed back onto the screen.
        you: secret ? "••••" : you,
        reply: secret ? SECRET : (hello ?? found?.answer?.a ?? (related.length ? UNSURE : NO_ANSWER)),
        related,
        link: id ? LINKS[id] : undefined,
        person: Boolean(found && (id ? NEEDS_PERSON.has(id) : true)),
      },
    ]);
    setQuestion("");
    setOpen(null);
    // Put the keyboard away so the answer can be read.
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Back to the greeting and the starter questions. Nothing was saved, so there is nothing else to clear. */
  function restart() {
    setTurns([]);
    setQuestion("");
    setOpen(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const last = turns[turns.length - 1];
  const chips = last ? last.related : STARTERS;

  return (
    <>
      <Card className="space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <CovenMark className="h-6 w-6 text-accent" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-ink">Coven helper</p>
            <p className="text-xs text-ink-mute">Ready answers. It cannot see your account or move money.</p>
          </div>
          {turns.length > 0 && (
            <button type="button" onClick={restart} className="min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-surface-2 px-4 text-xs font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              New chat
            </button>
          )}
        </div>

        <ul className="space-y-3" aria-live="polite">
          <li className={BOT}>Hi, what do you need help with?</li>
          {turns.map((t, i) => (
            <li key={i} ref={i === turns.length - 1 ? latest : undefined} className="animate-fade-in scroll-mt-20 space-y-2.5">
              <p className="ml-auto w-fit max-w-[88%] break-words rounded-2xl rounded-br-md bg-accent px-4 py-3 text-sm text-[color:var(--on-accent,#fff)]">{t.you}</p>
              <p className={BOT}>{t.reply}</p>
              {(t.link || t.person) && (
                <div className="space-y-2">
                  {t.link && (
                    <Link href={t.link[0]} className="inline-flex min-h-10 items-center rounded-full bg-accent px-4 py-2 text-sm font-bold text-[color:var(--on-accent,#fff)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
                      {t.link[1]}
                    </Link>
                  )}
                  {t.person && (
                    <div className="flex flex-wrap gap-2">
                      <ContactButtons />
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>

        {chips.length > 0 && (
          <div>
            {last && <p className="mb-2 text-xs font-semibold text-ink-mute">{last.reply === UNSURE ? "Tap the one you mean" : "Related"}</p>}
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button key={c} type="button" onClick={() => ask(c)} className={CHIP}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
        >
          <div className="min-w-0 flex-1">
            <Input data-enter="submit" aria-label="Your question" placeholder="Type your question" value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} />
          </div>
          <button
            type="submit"
            aria-label="Ask"
            disabled={!question.trim()}
            className={`flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,scale] duration-200 active:scale-90 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
              question.trim() ? "bg-accent text-[color:var(--on-accent,#fff)]" : "border border-line bg-surface-2 text-ink-mute"
            }`}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.1 14 12 3.4 13.9z" />
            </svg>
          </button>
        </form>
      </Card>

      <Card className="space-y-2 lg:col-start-2 lg:row-start-1">
        <p className="text-sm font-bold text-ink">Browse by topic</p>
        {TOPICS.map((topic) => {
          const list = topic.ids.map((id) => HELP_ANSWERS.find((h) => h.id === id)!).filter((h) => !h.only || testnet);
          const shown = open === topic.name;
          return (
            <div key={topic.name} className="rounded-2xl bg-surface-2">
              <button
                type="button"
                aria-expanded={shown}
                onClick={() => setOpen(shown ? null : topic.name)}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">{topic.name}</span>
                  <span className="block text-xs text-ink-mute">{list.length} questions</span>
                </span>
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-lg font-bold text-accent">
                  {shown ? "−" : "+"}
                </span>
              </button>
              {shown && (
                <div className="animate-fade-in flex flex-wrap gap-2 px-3 pb-3">
                  {list.map((h) => (
                    <button key={h.id} type="button" onClick={() => ask(h.q)} className={CHIP}>
                      {h.q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </>
  );
}
