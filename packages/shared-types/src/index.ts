export type AccountRole = "student" | "recruiter" | "employer_admin" | "institution_admin" | "admin";

export interface UserSummary {
  id: string;
  email: string;
  full_name: string;
  account_type: string;
  email_verified: boolean;
  roles: Array<{
    role: string;
    status: string;
    organization_id?: string | null;
    organization_name?: string | null;
    organization_status?: string | null;
  }>;
}

export interface JobRecord {
  id: string;
  organization_id: string;
  company_name: string;
  company_verified: boolean;
  title: string;
  slug: string;
  description: string;
  responsibilities?: string | null;
  education_criteria?: string | null;
  required_skills: string[];
  preferred_skills: string[];
  employment_type: string;
  work_mode: string;
  city?: string | null;
  state?: string | null;
  country: string;
  salary_min?: number | null;
  salary_max?: number | null;
  currency: string;
  deadline_at?: string | null;
  status: string;
  verification_status: string;
  source_name?: string;
  freshness_checked_at?: string;
  created_at: string;
}
