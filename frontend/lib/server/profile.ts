/** Server side of personal details. The table is private: only the server reads it. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { EMPTY_DETAILS, GENDERS, INCOME_SOURCES, type ProfileDetails, missingRequired } from "@/lib/profile";

export class ProfileError extends Error {}

/** True when migration 015 has not been run on this database. */
const missingTable = (error: { code?: string } | null) => error?.code === "42P01" || error?.code === "PGRST205";

/** Null when the table is not there yet. */
export async function loadDetails(userId: string): Promise<ProfileDetails | null> {
  const { data, error } = await getSupabaseAdmin().from("profile_details").select("*").eq("user_id", userId).maybeSingle();
  if (missingTable(error)) return null;
  if (error) throw new Error(error.message);
  if (!data) return EMPTY_DETAILS;
  return {
    fullName: data.full_name ?? "",
    gender: data.gender ?? "",
    phone: data.phone ?? "",
    country: data.country ?? "",
    jobTitle: data.job_title ?? "",
    employer: data.employer ?? "",
    incomeSource: data.income_source ?? "",
    salary: data.salary_usdc == null ? null : Number(data.salary_usdc),
    salaryOnly: Boolean(data.salary_only),
  };
}

/** The smallest payment that fills automatic accounts; 0 means every payment does. */
export const fillThreshold = (d: ProfileDetails | null) => (d?.salaryOnly && d.salary ? d.salary : 0);

function text(value: unknown, label: string, max: number): string {
  const clean = String(value ?? "").trim().replace(/\s+/g, " ");
  if (clean.length > max) throw new ProfileError(`${label} can be up to ${max} characters`);
  return clean;
}

function oneOf(value: unknown, choices: readonly string[], label: string): string {
  const clean = String(value ?? "");
  if (clean && !choices.includes(clean)) throw new ProfileError(`Choose a ${label} from the list`);
  return clean;
}

export function cleanDetails(input: Record<string, unknown>): ProfileDetails {
  const blank = input.salary === null || input.salary === undefined || String(input.salary).trim() === "";
  const salary = blank ? null : Math.round(Number(input.salary) * 1e6) / 1e6;
  if (salary !== null && !(salary > 0 && salary <= 1_000_000_000)) throw new ProfileError("Enter a salary above zero");
  const salaryOnly = Boolean(input.salaryOnly);
  if (salaryOnly && salary === null) throw new ProfileError("Enter your salary amount first");
  const phone = text(input.phone, "Phone number", 20);
  if (phone && !/^\+[0-9]{1,4} [0-9]{4,14}$/.test(phone)) {
    throw new ProfileError("Choose your country code and enter your number");
  }
  const details = {
    fullName: text(input.fullName, "Full name", 80),
    gender: oneOf(input.gender, GENDERS, "gender"),
    phone,
    country: text(input.country, "Country", 60),
    jobTitle: text(input.jobTitle, "Job", 80),
    employer: text(input.employer, "Employer", 80),
    incomeSource: oneOf(input.incomeSource, INCOME_SOURCES, "source of income"),
    salary,
    salaryOnly,
  };
  const missing = missingRequired(details);
  if (missing.length) throw new ProfileError(`Please fill in: ${missing.join(", ")}`);
  return details;
}

export async function saveDetails(userId: string, d: ProfileDetails): Promise<void> {
  const { error } = await getSupabaseAdmin().from("profile_details").upsert(
    {
      user_id: userId,
      full_name: d.fullName || null,
      gender: d.gender || null,
      phone: d.phone || null,
      country: d.country || null,
      job_title: d.jobTitle || null,
      employer: d.employer || null,
      income_source: d.incomeSource || null,
      salary_usdc: d.salary,
      salary_only: d.salaryOnly,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (missingTable(error)) throw new ProfileError("Personal details are not switched on yet");
  if (error) throw new Error(error.message);
}
