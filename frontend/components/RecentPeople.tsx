"use client";

import { useEffect } from "react";
import { Avatar } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useCached } from "@/lib/useCached";
import type { User } from "@/lib/types";

type Person = Pick<User, "id" | "username" | "display_name" | "avatar_url">;

/**
 * The people you sent money to before, in one row, so it stays in view above the keyboard. Those you
 * usually pay around now come first.
 */
export default function RecentPeople({ onSelect }: { onSelect: (person: Person) => void }) {
  const [people, setPeople] = useCached<Person[]>("recent-people", []);
  const [usual, setUsual] = useCached<Person[]>("usual-people", []);

  useEffect(() => {
    // A shortcut only: searching works without it.
    api<{ users?: Person[]; usual?: Person[] }>(`/api/users/recent?offset=${new Date().getTimezoneOffset()}`)
      .then((r) => {
        setPeople(r.users ?? []);
        setUsual(r.usual ?? []);
      })
      .catch(() => {});
  }, [setPeople, setUsual]);

  const now = new Set(usual.map((p) => p.id));
  const shown = [...usual, ...people.filter((p) => !now.has(p.id))];

  if (shown.length === 0) return null;
  return (
    <section aria-label="Sent to before">
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-ink-mute">Sent to before</h2>
      <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-3">
        {shown.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p)}
              className="flex w-18 cursor-pointer flex-col items-center gap-1.5 rounded-2xl py-2 transition-[background-color,scale] hover:bg-surface-2 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Avatar username={p.username} avatarUrl={p.avatar_url} size={48} />
              <span className="w-full truncate px-1 text-center text-xs font-semibold text-ink">@{p.username}</span>
              {now.has(p.id) && <span className="-mt-1 rounded-full bg-accent-soft px-1.5 text-[0.625rem] font-bold text-accent">Usual now</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
