"use client";

import { useEffect } from "react";

const TYPED = 'textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="date"]):not([readonly])';

/**
 * Makes room for the phone's keyboard. Its height goes into --keyboard, so pop-ups can sit on top of
 * it, and <html data-typing> hides the bottom bar while you type. The keyboard itself is the phone's
 * own and cannot be restyled from a web app.
 */
export default function KeyboardAware() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const view = window.visualViewport;
    let timer = 0;

    const typing = () => Boolean(document.activeElement?.matches(TYPED));
    const measure = () => {
      // The number pad is not the phone's keyboard, and reports its own height.
      if (!view || document.activeElement?.hasAttribute("data-pad")) return;
      // Pinch-zoom also shrinks the visual viewport, and is not a keyboard.
      const covered = view.scale > 1.01 || !typing() ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop);
      root.style.setProperty("--keyboard", `${Math.round(covered)}px`);
      // iPhone slides the screen up behind the keyboard; pop-ups start below what has gone off the top.
      root.style.setProperty("--keyboard-top", `${covered ? Math.round(view.offsetTop) : 0}px`);
    };
    // Only when the keyboard opens or closes. Doing this on scroll would drag you back to the field.
    const resized = () => {
      measure();
      // Inside a pop-up, keep the field being typed in on screen once the pop-up has shrunk.
      const field = document.activeElement as HTMLElement | null;
      if (typing() && field?.closest('[role="dialog"]')) requestAnimationFrame(() => field.scrollIntoView({ block: "nearest" }));
    };
    const update = () => {
      clearTimeout(timer);
      // A moment's wait, so moving between two fields does not flash the bar back.
      timer = window.setTimeout(() => {
        root.toggleAttribute("data-typing", typing());
        resized();
      }, 60);
    };

    // iPhone says nothing when the field being typed in leaves with its screen, which would
    // leave the bottom bar hidden on every screen after it.
    const gone = new MutationObserver(() => root.hasAttribute("data-typing") && !typing() && update());
    gone.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    view?.addEventListener("resize", resized);
    view?.addEventListener("scroll", measure);
    return () => {
      clearTimeout(timer);
      gone.disconnect();
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      view?.removeEventListener("resize", resized);
      view?.removeEventListener("scroll", measure);
      root.removeAttribute("data-typing");
      root.style.removeProperty("--keyboard");
      root.style.removeProperty("--keyboard-top");
    };
  }, []);
  return null;
}
