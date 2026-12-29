import { getAuthedUser, getSupabaseAdmin } from "@/lib/supabase";

const teamEmails = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** The team's own user ids, for alerting them. */
export async function teamIds(): Promise<string[]> {
  const allowed = teamEmails();
  if (allowed.length === 0) return [];
  const { data } = await getSupabaseAdmin().from("users").select("id").in("email", allowed);
  return (data ?? []).map((u) => u.id as string);
}

/**
 * Whether the caller is on the team: their Google sign-in email is listed in ADMIN_EMAILS (comma
 * separated). The email comes from the verified sign-in, never from anything the person can edit.
 * With the variable unset, nobody is.
 */
export async function isAdmin(req: Request): Promise<boolean> {
  const allowed = teamEmails();
  if (allowed.length === 0 || !(await getAuthedUser(req))) return false;
  const token = req.headers.get("authorization")!.replace(/^Bearer\s+/i, "");
  const { data } = await getSupabaseAdmin().auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  const google = data.user?.app_metadata?.providers?.includes("google");
  return Boolean(email && google && allowed.includes(email));
}
