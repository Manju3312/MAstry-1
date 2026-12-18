import {
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";

export type WorkspaceArea =
  | "student"
  | "recruiter"
  | "company_admin"
  | "institution_admin"
  | "campus"
  | "admin";

export interface NavItem {
  label: string;
  href: string;
  icon: any;
  secondary?: boolean;
}

export interface WorkspaceUser {
  id?: string;
  full_name: string;
  email?: string;
  account_type?: string;
  email_verified?: boolean;
  active_roles?: string[];
  pending_role_requests?: Array<{
    id: string;
    requested_role: string;
    status: string;
    review_note?: string | null;
  }>;
  profile_verification?: {
    student_verified?: boolean;
    status?: string;
  };
}

const RECRUITER_SHARED_NAV: NavItem[] = [
  { label: "Dashboard", href: "/recruiter/dashboard", icon: LayoutDashboard },
  { label: "My Jobs", href: "/recruiter/jobs", icon: BriefcaseBusiness },
  { label: "Create Job", href: "/recruiter/jobs/create", icon: Plus },
  { label: "Applicants", href: "/recruiter/applicants", icon: Users },
  { label: "Hiring Pipeline", href: "/recruiter/pipeline", icon: TrendingUp },
  { label: "Interviews", href: "/recruiter/interviews", icon: CalendarDays },
  { label: "Analytics", href: "/recruiter/analytics", icon: BookOpen },
  { label: "Company", href: "/recruiter/company", icon: Building2 },
  { label: "Verification", href: "/recruiter/company/verification", icon: ShieldCheck },
  { label: "AI Assistant", href: "/recruiter/ai/candidate-assistant", icon: Bot, secondary: true },
  { label: "Messages", href: "/messages", icon: MessageSquare, secondary: true },
  { label: "Settings", href: "/recruiter/settings", icon: Settings },
];

const CAMPUS_NAV: NavItem[] = [
  { label: "Dashboard", href: "/campus/dashboard", icon: LayoutDashboard },
  { label: "Students", href: "/campus/students", icon: Users },
  { label: "Opportunities", href: "/campus/opportunities", icon: BriefcaseBusiness },
  { label: "Placements", href: "/campus/placements", icon: GraduationCap },
  { label: "Reports", href: "/campus/reports", icon: FileText },
  { label: "Community", href: "/campus/community", icon: MessageSquare },
  { label: "AI Assistant", href: "/campus/ai/placement-assistant", icon: Bot, secondary: true },
  { label: "Settings", href: "/campus/settings", icon: Settings },
];

export type LoginPersonaKey = "student" | "recruiter" | "institution";

export interface PersonaCard {
  key: LoginPersonaKey;
  label: string;
  description: string;
  badge: string;
  icon: any;
  accountType: string;
  workspaceArea: WorkspaceArea;
  requiresOfficialEmail: boolean;
  emailNotice: string;
  emailPlaceholder: string;
  roleParamAliases: string[];
}

export const PERSONAS: PersonaCard[] = [
  {
    key: "student",
    label: "Student",
    description: "Find jobs, internships & grow your career",
    badge: "Any email",
    icon: GraduationCap,
    accountType: "student",
    workspaceArea: "student",
    requiresOfficialEmail: false,
    emailNotice: "",
    emailPlaceholder: "you@gmail.com or college email",
    roleParamAliases: ["student"],
  },
  {
    key: "recruiter",
    label: "Recruiter",
    description: "Post jobs, review applicants & hire talent",
    badge: "Work email required",
    icon: BriefcaseBusiness,
    accountType: "recruiter",
    workspaceArea: "recruiter",
    requiresOfficialEmail: true,
    emailNotice: "Recruiter accounts require an official work email — personal webmail like @gmail.com or @yahoo.com is not accepted.",
    emailPlaceholder: "you@company.com",
    roleParamAliases: ["recruiter", "employer", "employer_admin", "company_admin"],
  },
  {
    key: "institution",
    label: "Institution",
    description: "Manage placements, drives & campus recruiting",
    badge: "College email required",
    icon: Building2,
    accountType: "institution",
    workspaceArea: "institution_admin",
    requiresOfficialEmail: true,
    emailNotice: "Institution accounts require an official college/school email — personal webmail like @gmail.com or @yahoo.com is not accepted.",
    emailPlaceholder: "tpo@college.edu",
    roleParamAliases: ["institution", "institution_admin", "campus"],
  },
];

export function personaByKey(key: LoginPersonaKey): PersonaCard {
  return PERSONAS.find((p) => p.key === key) ?? PERSONAS[0];
}

export function personaByAccountType(accountType: string): PersonaCard {
  return PERSONAS.find((p) => p.accountType === accountType) ?? PERSONAS[0];
}

export const NAV_MAP: Record<WorkspaceArea, NavItem[]> = {
  student: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Find Jobs", href: "/dashboard/jobs", icon: Search },
    { label: "Opportunities", href: "/dashboard/opportunities", icon: Sparkles },
    { label: "AI Career Agent", href: "/dashboard/ai-agent", icon: Bot },
    { label: "AI Assistant", href: "/ai-assistant", icon: Sparkles, secondary: true },
    { label: "Resume Center", href: "/dashboard/resume", icon: FileText },
    { label: "Applications", href: "/dashboard/applications", icon: ClipboardList },
    { label: "Verification", href: "/dashboard/verification", icon: ShieldCheck },
    { label: "Community", href: "/community", icon: Users },
    { label: "Messages", href: "/messages", icon: MessageSquare },
    { label: "Career Growth", href: "/dashboard/growth", icon: TrendingUp },
    { label: "Mock Interviews", href: "/dashboard/interviews", icon: CalendarDays, secondary: true },
    { label: "Saved Jobs", href: "/dashboard/saved-jobs", icon: BriefcaseBusiness, secondary: true },
    { label: "Profile", href: "/dashboard/profile", icon: UserRound, secondary: true },
    { label: "Settings", href: "/dashboard/settings", icon: Settings },
  ],
  recruiter: RECRUITER_SHARED_NAV,
  company_admin: [
    { label: "Company Overview", href: "/recruiter/company", icon: Building2 },
    { label: "Company Verification", href: "/recruiter/company/verification", icon: ShieldCheck },
    { label: "Team Management", href: "/recruiter/team", icon: UserRound },
    { label: "Job Management", href: "/recruiter/jobs", icon: BriefcaseBusiness },
    { label: "Create Job", href: "/recruiter/jobs/create", icon: Plus },
    { label: "Applicants", href: "/recruiter/applicants", icon: Users },
    { label: "Hiring Pipeline", href: "/recruiter/pipeline", icon: TrendingUp },
    { label: "Hiring Analytics", href: "/recruiter/analytics", icon: BookOpen },
    { label: "Recruiter Home", href: "/recruiter/dashboard", icon: LayoutDashboard, secondary: true },
    { label: "AI Insights", href: "/recruiter/company/ai/recruitment-insights", icon: Bot, secondary: true },
    { label: "Settings", href: "/recruiter/settings", icon: Settings },
  ],
  institution_admin: CAMPUS_NAV,
  campus: CAMPUS_NAV,
  admin: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Role Requests", href: "/admin/role-requests", icon: UserRound },
    { label: "Profile Proofs", href: "/admin/profile-verifications", icon: GraduationCap },
    { label: "Company Proofs", href: "/admin/verification", icon: ShieldCheck },
    { label: "Institution Proofs", href: "/admin/institution-verifications", icon: Building2 },
    { label: "Job Approvals", href: "/admin/jobs", icon: BriefcaseBusiness },
    { label: "Organizations", href: "/admin/organizations", icon: Building2, secondary: true },
    { label: "Users", href: "/admin/users", icon: Users, secondary: true },
    { label: "Communities", href: "/admin/communities", icon: MessageSquare, secondary: true },
    { label: "Moderation", href: "/admin/moderation", icon: ClipboardList, secondary: true },
    { label: "Reports", href: "/admin/reports", icon: FileText, secondary: true },
    { label: "AI Knowledge", href: "/admin/ai-knowledge", icon: Bot, secondary: true },
    { label: "Subscriptions", href: "/admin/subscriptions", icon: Sparkles, secondary: true },
    { label: "Audit Logs", href: "/admin/audit-logs", icon: BookOpen, secondary: true },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ],
};

export function normalizeArea(area: WorkspaceArea): WorkspaceArea {
  return area === "campus" ? "institution_admin" : area;
}

export function resolvePrimaryArea(user?: Partial<WorkspaceUser> | null): WorkspaceArea {
  if (!user) return "student";
  const roles = user.active_roles || [];
  if (roles.includes("admin") || roles.includes("platform_admin") || user.account_type === "admin") return "admin";
  if (roles.includes("institution_admin") || user.account_type === "institution") return "institution_admin";
  if (roles.includes("employer_admin") || user.account_type === "employer") return "company_admin";
  if (roles.includes("recruiter") || user.account_type === "recruiter") return "recruiter";
  return "student";
}

export function allowedAreasForUser(user?: Partial<WorkspaceUser> | null): WorkspaceArea[] {
  if (!user) return ["student"];
  const roles = new Set(user.active_roles || []);
  if (roles.size === 0 && user.account_type) {
    if (user.account_type === "admin") roles.add("admin");
    else if (user.account_type === "institution") roles.add("institution_admin");
    else if (user.account_type === "employer") roles.add("employer_admin");
    else if (user.account_type === "recruiter") roles.add("recruiter");
    else roles.add("student");
  }
  const areas: WorkspaceArea[] = [];
  if (roles.has("student")) areas.push("student");
  if (roles.has("recruiter")) areas.push("recruiter");
  if (roles.has("employer_admin") || roles.has("employer")) {
    if (!areas.includes("recruiter")) areas.push("recruiter");
    areas.push("company_admin");
  }
  if (roles.has("institution_admin") || roles.has("institution")) areas.push("institution_admin");
  if (roles.has("admin") || roles.has("platform_admin")) areas.push("admin");
  return areas.length > 0 ? areas : ["student"];
}

export function canAccessArea(user: Partial<WorkspaceUser>, area: WorkspaceArea): boolean {
  const normalized = normalizeArea(area);
  const allowed = allowedAreasForUser(user);
  if (normalized === "company_admin") {
    return allowed.includes("company_admin") || allowed.includes("recruiter");
  }
  return allowed.includes(normalized);
}

export function areaHomeHref(area: WorkspaceArea): string {
  const norm = normalizeArea(area);
  if (norm === "admin") return "/admin";
  if (norm === "institution_admin") return "/campus/dashboard";
  if (norm === "company_admin") return "/recruiter/company";
  if (norm === "recruiter") return "/recruiter/dashboard";
  return "/dashboard";
}

export function homeHrefForUser(
  user?: Partial<WorkspaceUser> | null,
  options: { isNewUser?: boolean; respectPending?: boolean } = {}
): string {
  if (!user) return "/login";
  const primary = resolvePrimaryArea(user);
  if (primary === "student" && options.respectPending !== false) {
    const hasPending = (user.pending_role_requests || []).some((r) => r.status === "pending");
    if (hasPending) return "/pending-approval";
  }
  if (options.isNewUser) {
    if (primary === "recruiter" || primary === "company_admin") return "/recruiter/onboarding";
    if (primary === "student") return "/onboarding";
  }
  return areaHomeHref(primary);
}

export function areaTitle(area: WorkspaceArea): string {
  const norm = normalizeArea(area);
  if (norm === "admin") return "Super Admin";
  if (norm === "institution_admin") return "Institution Admin";
  if (norm === "company_admin") return "Company Admin";
  if (norm === "recruiter") return "Recruiter";
  return "Student";
}

export function subBrandForArea(area: WorkspaceArea): string | undefined {
  const norm = normalizeArea(area);
  if (norm === "recruiter" || norm === "company_admin") return "Recruit";
  if (norm === "institution_admin") return "Campus";
  if (norm === "admin") return "Admin";
  return undefined;
}

export function searchConfigForArea(area: WorkspaceArea): { placeholder: string; route: string } {
  const norm = normalizeArea(area);
  if (norm === "recruiter" || norm === "company_admin") {
    return { placeholder: "Search applicants, jobs, skills...", route: "/recruiter/applicants" };
  }
  if (norm === "institution_admin") {
    return { placeholder: "Search consented students or drives...", route: "/campus/students" };
  }
  if (norm === "admin") {
    return { placeholder: "Search users, orgs, or reports...", route: "/admin/users" };
  }
  return { placeholder: "Search jobs, internships, companies...", route: "/dashboard/jobs" };
}

export function roleLabel(area: WorkspaceArea): string {
  const norm = normalizeArea(area);
  if (norm === "admin") return "Super Admin";
  if (norm === "institution_admin") return "Institution Admin";
  if (norm === "company_admin") return "Company Admin";
  if (norm === "recruiter") return "Recruiter Portal";
  return "Student Account";
}
