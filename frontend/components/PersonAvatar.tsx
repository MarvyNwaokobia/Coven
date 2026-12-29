"use client";

import { useEffect, useState } from "react";
import { Avatar } from "./ui";
import { api } from "@/lib/api-client";

/** Pictures already looked up, so the steps of one payment ask only once. */
const known = new Map<string, string | null>();

/** An avatar for when only the username is at hand. Initials show until the picture is found. */
export default function PersonAvatar({ username, size, ring }: { username: string; size?: number; ring?: boolean }) {
  const [found, setFound] = useState<{ username: string; url: string | null } | null>(null);

  useEffect(() => {
    if (known.has(username)) return;
    let stale = false;
    api<{ user: { avatar_url: string | null } }>(`/api/users/${encodeURIComponent(username)}`)
      .then(({ user }) => {
        known.set(username, user.avatar_url);
        if (!stale) setFound({ username, url: user.avatar_url });
      })
      // The initials are a fine stand-in.
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [username]);

  const url = known.get(username) ?? (found?.username === username ? found.url : null);
  return <Avatar username={username} avatarUrl={url} size={size} ring={ring} />;
}
