import type { Warning } from "@/lib/safety";

/** What to think about before paying or joining someone. Nothing at all for people you know. */
export default function SafetyNotes({ known, warnings, first }: { known?: boolean; warnings?: Warning[]; first: string }) {
  if (known !== false) return null;
  if (!warnings?.length) return <p className="text-xs font-semibold text-ink-mute">{first}</p>;
  return (
    <ul role="note" className="w-full space-y-1.5">
      {warnings.map((w) => (
        <li key={w.text} className={`rounded-2xl px-3 py-2 text-xs font-semibold ${w.strong ? "bg-neg-soft text-neg" : "bg-warn-soft text-warn"}`}>
          {w.text}
        </li>
      ))}
    </ul>
  );
}
