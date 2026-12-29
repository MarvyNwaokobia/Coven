/** Why someone blocked a person, and what the team sees about it. */
export const REPORT_REASON_MAX = 200;
export const REPORT_REASONS = ["Scam", "Spam", "I don't know them"];

export type Report = {
  id: string;
  by: string;
  reason: string | null;
  context: string | null;
  at: string;
  reviewed: boolean;
};

export type ReportedPerson = { id: string; username: string; reporters: number; open: number; suspended: boolean; reports: Report[] };
