"use client";

import { useEffect } from "react";
import { Avatar } from "@/components/ui";
import { api } from "@/lib/api-client";
import { useCached } from "@/lib/useCached";
import type { User } from "@/lib/types";

type Person = Pick<User, "id" | "username" | "display_name" | "avatar_url">;

/** The people you sent money to before, in one row, so it stays in view above the keyboard. */
export default function RecentPeople({ onSelect }: { onSelect: (person: Person) => void }) {
  const [people, setPeople] = useCached<Person[]>("recent-people", []);

  useEffect(() => {
    // A shortcut only: searching works without it.
    api<{ users?: Person[] }>("/api/users/recent").then((r) => setPeople(r.users ?? [])).catch(() => {});
  }, [setPeople]);

  if (people.length === 0) return null;
  return (
    <section aria-label="Sent to before">
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-ink-mute">Sent to before</h2>
      <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-3">
        {people.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p)}
              className="flex w-18 cursor-pointer flex-col items-center gap-1.5 rounded-2xl py-2 transition-[background-color,scale] hover:bg-surface-2 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Avatar username={p.username} avatarUrl={p.avatar_url} size={48} />
              <span className="w-full truncate px-1 text-center text-xs font-semibold text-ink">@{p.username}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
