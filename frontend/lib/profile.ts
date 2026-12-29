/** Personal and income details, shared by the Profile page and the server. */
export const GENDERS = ["Woman", "Man", "Non-binary", "Prefer not to say"] as const;

export const INCOME_SOURCES = ["Salary", "Business", "Freelance", "Allowance", "Investments", "Other"] as const;

export interface ProfileDetails {
  fullName: string;
  gender: string;
  phone: string;
  country: string;
  jobTitle: string;
  employer: string;
  incomeSource: string;
  /** What a salary payment comes to, in USDC. */
  salary: number | null;
  /** Fill automatic accounts only when at least the salary arrives. */
  salaryOnly: boolean;
}

export const EMPTY_DETAILS: ProfileDetails = {
  fullName: "",
  gender: "",
  phone: "",
  country: "",
  jobTitle: "",
  employer: "",
  incomeSource: "",
  salary: null,
  salaryOnly: false,
};
