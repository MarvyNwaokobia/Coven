"use client";

import { useEffect, useRef, useState } from "react";

const TRIGGER = 72; // how far the page must travel before letting go refreshes
const MAX = 120;
const HOLD_MS = 900; // long enough for the rings to be seen and the new data to start arriving

/**
 * Pull down from the top to refresh, for the installed app, which has no reload button. In a browser
 * tab this does nothing, because the browser already offers it. The page slides down from under the
 * header, and the Coven rings draw themselves in the gap.
 */
export default function PullToRefresh({ onRefresh }: { onRefresh: () => void }) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!installed) return;
    // The system's own bounce would move the header too, and fight this one.
    document.documentElement.style.overscrollBehaviorY = "none";

    let start: { x: number; y: number } | null = null;
    let distance = 0;
    let busy = false;
    let frame = 0;
    let timer = 0;

    // Looked up each time: every page, and every refresh, brings a new one.
    const page = () => document.getElementById("main");
    const place = (y: number, smooth: boolean) => {
      const el = page();
      if (!el) return;
      el.style.transition = smooth ? "translate 420ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
      el.style.translate = y ? `0 ${y}px` : "";
      setPull(y);
    };

    const begin = (e: TouchEvent) => {
      // Not while a pop-up is open: pulling there scrolls the pop-up.
      const blocked = busy || window.scrollY > 0 || !page() || document.querySelector('[role="dialog"]');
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
      if (dy <= 0 && distance === 0) return;
      if (e.cancelable) e.preventDefault();
      // The further it is pulled, the harder it gets.
      distance = dy <= 0 ? 0 : MAX * (1 - Math.exp(-dy / 180));
      setDragging(true);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => place(distance, false));
    };
    const end = () => {
      if (!start) return;
      start = null;
      cancelAnimationFrame(frame);
      setDragging(false);
      if (distance < TRIGGER) return place(0, true);
      busy = true;
      setLoading(true);
      place(TRIGGER, true);
      refresh.current();
      // Keep the freshly drawn page where the old one was, then let it glide home.
      frame = requestAnimationFrame(() => place(TRIGGER, false));
      timer = window.setTimeout(() => {
        place(0, true);
        setLoading(false);
        busy = false;
      }, HOLD_MS);
    };

    window.addEventListener("touchstart", begin, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener("touchstart", begin);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, []);

  const progress = Math.min(1, pull / TRIGGER);
  const rings = [
    { cx: 16, cy: 10 },
    { cx: 22, cy: 21 },
    { cx: 10, cy: 21 },
  ];
  return (
    <div
      role="status"
      aria-label={loading ? "Refreshing" : undefined}
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-20 flex justify-center overflow-hidden lg:pl-64"
      style={{ height: pull, transition: dragging ? "none" : "height 420ms cubic-bezier(0.22, 1, 0.36, 1)" }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        className="h-10 w-10 shrink-0 self-center text-accent"
        style={{ opacity: loading ? 1 : progress, scale: String(0.6 + progress * 0.4), rotate: `${loading ? 0 : progress * 120 - 120}deg` }}
      >
        {rings.map((r, i) => (
          <circle
            key={i}
            {...r}
            r="6"
            pathLength={1}
            className={loading ? "coven-ring" : undefined}
            style={
              loading
                ? { animationDelay: `${i * 140}ms` }
                : // Each ring draws itself in its own third of the pull.
                  { strokeDasharray: 1, strokeDashoffset: 1 - Math.max(0, Math.min(1, progress * 3 - i)) }
            }
          />
        ))}
      </svg>
    </div>
  );
}
