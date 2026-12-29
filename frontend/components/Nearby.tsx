"use client";

import { useEffect, useState } from "react";
import { Alert, Avatar, Button } from "@/components/ui";
import Loader from "@/components/Loader";
import { api } from "@/lib/api-client";

type Person = { username: string; avatar_url: string | null };

const EVERY_MS = 5000;

/** Off until tapped. While on, this device's place is shared so two people side by side find each other. */
export default function Nearby({ onSelect }: { onSelect: (username: string) => void }) {
  const [on, setOn] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const stop = (why: string) => {
      setError(why);
      setOn(false);
    };
    const look = () =>
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          if (stopped) return;
          try {
            const r = await api<{ people: Person[] }>("/api/nearby", { json: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy } });
            if (stopped) return;
            setPeople(r.people);
            timer = setTimeout(look, EVERY_MS);
          } catch (e) {
            if (!stopped) stop(e instanceof Error ? e.message : "Could not look nearby");
          }
        },
        (e) => !stopped && stop(e.code === 1 ? "Location is turned off for Coven. Allow it in your phone's settings." : "Your location could not be read. Try again."),
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 }
      );
    // Leaving the app forgets you at once; coming back means tapping again.
    const hidden = () => document.hidden && setOn(false);
    document.addEventListener("visibilitychange", hidden);
    if (navigator.geolocation) look();
    else stop("This device cannot share its location.");
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hidden);
      api("/api/nearby", { method: "DELETE" }).catch(() => {});
    };
  }, [on]);

  return (
    <section aria-label="Nearby" className="space-y-3 rounded-3xl bg-surface p-4 shadow-e1">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">Nearby</p>
          <p className="text-xs text-ink-mute">{on ? "Ask them to open this too" : "Standing together? Find each other"}</p>
        </div>
        <Button
          size="sm"
          variant={on ? "ghost" : "secondary"}
          onClick={() => {
            setError("");
            setPeople(null);
            setOn(!on);
          }}
        >
          {on ? "Stop" : "Find"}
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {on &&
        (people?.length ? (
          <ul className="divide-y divide-line">
            {people.map((p) => (
              <li key={p.username}>
                <button type="button" onClick={() => onSelect(p.username)} className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2 text-left">
                  <Avatar username={p.username} avatarUrl={p.avatar_url} />
                  <span className="truncate text-sm font-bold text-ink">@{p.username}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div role="status" className="flex items-center gap-2 text-xs text-ink-soft">
            <Loader variant="row" />
            Looking. Your location is shared only while this is on.
          </div>
        ))}
    </section>
  );
}
