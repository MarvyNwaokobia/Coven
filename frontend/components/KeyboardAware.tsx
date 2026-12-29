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
      if (!view) return;
      // Pinch-zoom also shrinks the visual viewport, and is not a keyboard.
      const covered = view.scale > 1.01 || !typing() ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop);
      root.style.setProperty("--keyboard", `${Math.round(covered)}px`);
      // Inside a pop-up, keep the field being typed in on screen once the pop-up has shrunk.
      const field = document.activeElement as HTMLElement | null;
      if (covered && field?.closest('[role="dialog"]')) requestAnimationFrame(() => field.scrollIntoView({ block: "nearest" }));
    };
    const update = () => {
      clearTimeout(timer);
      // A moment's wait, so moving between two fields does not flash the bar back.
      timer = window.setTimeout(() => {
        root.toggleAttribute("data-typing", typing());
        measure();
      }, 60);
    };

    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
      root.removeAttribute("data-typing");
      root.style.removeProperty("--keyboard");
    };
  }, []);
  return null;
}
