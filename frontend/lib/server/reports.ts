import { getSupabaseAdmin } from "@/lib/supabase";
import { teamIds } from "@/lib/server/admin";
import { pushMessage } from "@/lib/server/push";
import { missingTable } from "@/lib/server/categories";
import { REPORT_REASON_MAX, type ReportedPerson } from "@/lib/reports";

/** Saves a report and alerts the team. The block has already happened, so a failure here is logged and never thrown. */
export async function fileReport(reporterId: string, reportedId: string, reason: unknown, context: string): Promise<void> {
  const text = typeof reason === "string" ? reason.replace(/\s+/g, " ").trim().slice(0, REPORT_REASON_MAX) : "";
  const { error } = await getSupabaseAdmin()
    .from("reports")
    .insert({ reporter_id: reporterId, reported_id: reportedId, reason: text || null, context });
  if (error) {
    if (!missingTable(error)) console.error("[report-failed]", reporterId, reportedId, error.message);
    return;
  }
  const { data: who } = await getSupabaseAdmin().from("users").select("username").eq("id", reportedId).maybeSingle();
  await pushMessage(await teamIds(), {
    title: "New report",
    body: `@${who?.username ?? "someone"} was reported${text ? `: ${text}` : ""}`,
    href: "/admin/reports",
    tag: "report",
  });
}

/** Everyone who has been reported, those still to be looked at first. Null before the migration has run. */
export async function reportedPeople(): Promise<ReportedPerson[] | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("reports").select("*").order("created_at", { ascending: false }).limit(500);
  if (missingTable(error)) return null;
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.flatMap((r) => [r.reporter_id as string, r.reported_id as string]))];
  const { data: users } = await admin.from("users").select("*").in("id", ids);
  const name = new Map((users ?? []).map((u) => [u.id as string, u.username as string]));
  const suspended = new Set((users ?? []).filter((u) => u.suspended_at).map((u) => u.id as string));

  const people = new Map<string, ReportedPerson>();
  for (const r of rows) {
    const person: ReportedPerson = people.get(r.reported_id) ?? { id: r.reported_id, username: name.get(r.reported_id) ?? "unknown", reporters: 0, open: 0, suspended: suspended.has(r.reported_id), reports: [] };
    person.reports.push({ id: r.id, by: name.get(r.reporter_id) ?? "unknown", reason: r.reason, context: r.context, at: r.created_at, reviewed: Boolean(r.reviewed_at) });
    people.set(r.reported_id, person);
  }
  for (const person of people.values()) {
    person.reporters = new Set(person.reports.map((r) => r.by)).size;
    person.open = person.reports.filter((r) => !r.reviewed).length;
  }
  return [...people.values()].sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || b.reporters - a.reporters);
}

/** Marks the reports about one person as looked at. */
export async function markReviewed(reportIds: string[]): Promise<void> {
  if (reportIds.length === 0) return;
  const { error } = await getSupabaseAdmin().from("reports").update({ reviewed_at: new Date().toISOString() }).in("id", reportIds);
  if (error) throw new Error(error.message);
}
