/** An optional reason for declining a money request. It travels in the decline alert's note. */
export const DECLINE_REASON_MAX = 100;
export const DECLINE_REASONS = ["Already paid", "Wrong person", "I don't owe this", "Not right now"];

const PREFIX = "Reason: ";

export const declineNote = (reason: string) => PREFIX + reason;

export const declineReason = (note: string | null | undefined) =>
  note?.startsWith(PREFIX) ? note.slice(PREFIX.length) : null;
