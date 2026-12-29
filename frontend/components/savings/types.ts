import type { SavingsPosition } from "@/lib/savings";

/** What the pop-up is doing. */
export type Panel =
  | { type: "deposit" | "withdraw" | "break" | "auto" | "stop-auto"; position: SavingsPosition }
  | { type: "new-lock" }
  | { type: "new-target" };
