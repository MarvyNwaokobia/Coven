import { useTouch } from "@/lib/useTouch";

/** Spread onto a search box: on phones it is typed with Coven's keyboard, and the phone's stays away. */
export function useSearchPad() {
  return useTouch() ? ({ inputMode: "none", "data-pad": "search" } as const) : {};
}
