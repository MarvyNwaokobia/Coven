import { TELEGRAM_URL, X_URL } from "@/lib/community";

const LINK =
  "inline-flex min-h-10 items-center rounded-full border border-line px-4 py-2 text-sm font-bold text-ink transition-colors duration-200 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The ways to reach a person. */
export default function ContactButtons() {
  return (
    <>
      <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
        Telegram
      </a>
      <a href="mailto:kobialtd@gmail.com" className={LINK}>
        Email
      </a>
      <a href={X_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
        X
      </a>
    </>
  );
}
