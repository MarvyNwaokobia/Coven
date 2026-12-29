import { useSyncExternalStore } from "react";

const QUERY = "(pointer: coarse)";

function subscribe(changed: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", changed);
  return () => list.removeEventListener("change", changed);
}

/** True on a phone or tablet, where typing brings up an on-screen keyboard. */
export function useTouch(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
