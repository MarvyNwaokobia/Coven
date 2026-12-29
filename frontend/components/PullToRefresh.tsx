"use client";

import { useEffect, useState } from "react";

const TRIGGER = 64; // how far the indicator must travel before letting go reloads

/**
 * Pull down from the top to reload, for the installed app, which has no reload button. In a browser
 * tab this does nothing, because the browser already offers it.
 */
export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!installed) return;

    let start: { x: number; y: number } | null = null;
    let distance = 0;

    const begin = (e: TouchEvent) => {
      // Not while a pop-up is open: pulling there scrolls the pop-up.
      const blocked = window.scrollY > 0 || document.querySelector('[role="dialog"]');
      start = !blocked && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      distance = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = e.touches[0].clientX - start.x;
      // A sideways swipe belongs to the balance cards.
      if (distance === 0 && Math.abs(dx) > Math.abs(dy)) {
        start = null;
        return;
      }
      distance = Math.max(0, Math.min(dy * 0.5, TRIGGER + 24));
      setPull(distance);
    };
    const end = () => {
      if (start && distance >= TRIGGER) {
        setLoading(true);
        window.location.reload();
      } else {
        setPull(0);
      }
      start = null;
    };

    window.addEventListener("touchstart", begin, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", begin);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, []);

  if (pull === 0 && !loading) return null;
  return (
    <div
      role="status"
      aria-label={loading ? "Refreshing" : "Pull to refresh"}
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-50 flex justify-center"
      style={{ transform: `translateY(${loading ? TRIGGER : pull}px)` }}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-accent shadow-e2">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`h-5 w-5 ${loading ? "animate-spin" : ""}`}
          style={loading ? undefined : { transform: `rotate(${pull * 4}deg)`, opacity: Math.min(1, pull / TRIGGER) }}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" />
        </svg>
      </span>
    </div>
  );
}
