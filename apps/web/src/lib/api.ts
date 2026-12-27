export const API_BASE_URL = (() => {
  const url = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") {
      // Do not crash Next.js build / static prerendering before env vars are linked.
      return "";
    }
    return "http://localhost:8002";
  }
  return url.replace(/\/+$/, "");
})();

export const API_V1 = API_BASE_URL ? `${API_BASE_URL}/api/v1` : "/api/v1";

const TOKEN_STORAGE_KEY = "mastry_access_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export interface RoleEntry {
  role: string;
  status: string;
  organization_id?: string | null;
  organization_name?: string | null;
  organization_status?: string | null;
  member_status?: string | null;
}

export interface PendingRoleRequest {
  id: string;
  requested_role: string;
  status: string;
  organization_id?: string | null;
  review_note?: string | null;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string;
  phone?: string | null;
  full_name: string;
  account_type: string;
  email_verified: boolean;
  active_roles: string[];
  roles: RoleEntry[];
  pending_role_requests: PendingRoleRequest[];
  profile_verification?: {
    student_verified: boolean;
    status: string;
    verification_kind?: string | null;
    verification_method?: string | null;
    review_notes?: string | null;
    reviewed_at?: string | null;
  };
}

export interface PublicStats {
  verified_jobs: number;
  verified_employers: number;
  opportunities: number;
  students: number;
}

export type RequirementMode = "required" | "optional" | "hidden";

export type QuestionType =
  | "short_answer"
  | "long_answer"
  | "yes_no"
  | "single_select"
  | "multiple_select"
  | "number"
  | "url"
  | "date";

export interface ApplicationRequirements {
  standard: Record<string, RequirementMode>;
  education: Record<string, RequirementMode>;
  professional: Record<string, RequirementMode>;
}

export interface CustomQuestionItem {
  id?: string;
  job_id?: string;
  question_text: string;
  question_description?: string | null;
  question_type: QuestionType;
  options: string[];
  is_required: boolean;
  display_order: number;
  is_locked?: boolean;
}

export interface ApplicationSnapshot {
  job_title?: string;
  personal?: {
    full_name?: string;
    email?: string;
    phone?: string;
    linkedin_url?: string;
    github_url?: string;
    portfolio_url?: string;
  };
  education?: {
    college_name?: string;
    degree?: string;
    branch?: string;
    current_year?: string;
    current_semester?: string;
    graduation_year?: string | number | null;
    cgpa?: string | number | null;
    backlogs?: string;
  };
  professional?: {
    experience_level?: string;
    previous_company?: string;
    previous_role?: string;
    work_experience?: string;
    internship_experience?: string;
    technical_skills?: string;
    certifications?: string;
    projects?: string;
  };
}

export const DEFAULT_APPLICATION_REQUIREMENTS: ApplicationRequirements = {
  standard: {
    full_name: "required",
    email: "required",
    phone: "required",
    resume: "required",
    linkedin_url: "optional",
    github_url: "optional",
    portfolio_url: "optional",
  },
  education: {
    college_name: "optional",
    degree: "optional",
    branch: "optional",
    current_year: "optional",
    current_semester: "optional",
    graduation_year: "optional",
    cgpa: "optional",
    backlogs: "optional",
  },
  professional: {
    experience_level: "optional",
    previous_company: "optional",
    previous_role: "optional",
    work_experience: "optional",
    internship_experience: "optional",
    technical_skills: "optional",
    certifications: "optional",
    projects: "optional",
  },
};

export interface JobItem {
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
  experience_min_months?: number;
  experience_max_months?: number | null;
  graduation_years?: number[];
  eligibility_rules?: Record<string, unknown>;
  application_requirements?: ApplicationRequirements;
  custom_questions?: CustomQuestionItem[];
  screening_questions?: string[];
  deadline_at?: string | null;
  status: string;
  verification_status: string;
  created_at: string;
}

export interface OpportunityItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  organizer: string;
  location?: string | null;
  mode: string;
  deadline_at?: string | null;
  apply_url?: string | null;
  description: string;
  organization_id?: string | null;
}

export interface OpportunityApplicationItem {
  id: string;
  opportunity_id: string;
  title: string;
  category: string;
  organizer: string;
  mode: string;
  status: string;
  recruiter_note?: string | null;
  created_at?: string | null;
}

export interface ResumeItem {
  id: string;
  title: string;
  file_name: string;
  file_type: string;
  is_default: boolean;
  parsed_status: string;
  raw_text?: string;
  created_at?: string;
}

export interface ResumeVersionItem {
  id: string;
  resume_id?: string | null;
  job_id?: string | null;
  title: string;
  template_name?: string;
  content_markdown: string;
  ats_score: number;
  is_approved: boolean;
  created_at?: string;
}

export interface ResumeTemplateItem {
  id: string;
  name: string;
  best_for: string;
  layout: string;
  ats_rating: string;
  accent: string;
  font: string;
}

export interface AIUsageSummary {
  messages_30d: number;
  tokens_30d: number;
  prompt_tokens_30d?: number;
  completion_tokens_30d?: number;
  errors_30d: number;
  estimated_cost_usd_30d: number;
  daily_limit?: number;
}

export interface ApplicationItem {
  id: string;
  job_id: string;
  job_title: string;
  job_slug?: string | null;
  company_name: string;
  status: string;
  submitted_at?: string | null;
  created_at?: string | null;
  resume_version_id?: string | null;
  resume_title?: string | null;
  ats_score?: number | null;
  events?: Array<{
    id: string;
    event_type: string;
    previous_status?: string | null;
    new_status?: string | null;
    source: string;
    note?: string | null;
    created_at: string;
  }>;
  answers?: Array<{ question: string; answer: string }>;
  interviews?: Array<{
    id: string;
    title: string;
    scheduled_at: string;
    meeting_link?: string | null;
    status: string;
  }>;
}

export interface CommunityChannel {
  id: string;
  name: string;
  slug: string;
  channel_type: string;
  description?: string | null;
}

export interface CommunitySummary {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  visibility: string;
  members_count: number;
  is_member: boolean;
  channels: CommunityChannel[];
}

export interface CommunityMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_email?: string | null;
  sender_role?: string;
  body: string;
  parent_message_id?: string | null;
  reactions: number;
  reaction_counts?: Record<string, number>;
  my_reactions?: string[];
  created_at: string;
}

export interface DirectConversationItem {
  id: string;
  participants: string[];
}

export interface AgentRunItem {
  id: string;
  prompt: string;
  status: string;
  current_step?: string | null;
  started_at: string;
  completed_at?: string | null;
  steps: Array<{
    step_order: number;
    step_name: string;
    status: string;
    summary?: string | null;
  }>;
  approvals: Array<{
    approval_id: string;
    job_id: string;
    job_title: string;
    company_name: string;
    ats_score: number;
    resume_version_id?: string | null;
    resume_title?: string | null;
    resume_preview?: string | null;
    prepared_answers?: Record<string, string>;
    payload_hash?: string | null;
    expires_at?: string | null;
    application_id?: string | null;
    invalidated_reason?: string | null;
    status: string;
  }>;
}

export interface AIMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Array<{
    title: string;
    category: string;
    page?: number | null;
    section?: string | null;
    similarity?: number;
    version?: number;
  }>;
  tools_used?: string[];
  model?: string | null;
  created_at?: string | null;
}

export interface AIConversationItem {
  id: string;
  title: string;
  role_context: string;
  status: string;
  updated_at?: string | null;
  last_message?: AIMessageItem | null;
  messages?: AIMessageItem[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth, headers, ...rest } = options;
  if (!API_BASE_URL && process.env.NODE_ENV === "production") {
    throw new Error("Backend API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in Vercel Environment Variables.");
  }
  const token = skipAuth ? null : getStoredToken();
  const isFormData = typeof FormData !== "undefined" && rest.body instanceof FormData;

  const mergedHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(!isFormData ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string> | undefined),
  };
  if (token && !mergedHeaders.Authorization) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  const url = path.startsWith("http") ? path : `${API_V1}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
    credentials: "include",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg) detail = body.detail[0].msg;
      else if (typeof body?.message === "string") detail = body.message;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface SpecialistAgentItem {
  id: string;
  name: string;
  group: string;
  description: string;
  quick_prompts: string[];
}

export interface AIMemoryItem {
  id: string;
  category: string;
  memory_key: string;
  memory_value: string;
  provenance: "verified" | "user_stated" | "inferred";
  confidence?: number;
  expires_at?: string | null;
  is_active: boolean;
  updated_at?: string | null;
}

export interface AILearningItem {
  id: string;
  subject: string;
  topic: string;
  mode: string;
  mastery_percent: number;
  completed_lessons: string[];
  weak_areas: string[];
  last_studied_at?: string | null;
}

export interface AIPracticeTestItem {
  id: string;
  subject: string;
  topic: string;
  exam_pattern: string;
  difficulty: string;
  questions: Array<{
    id: string;
    question: string;
    type?: string;
    options?: string[];
    correct_answer?: string;
    explanation?: string;
  }>;
  answers: Record<string, string>;
  evaluation?: {
    correct?: number;
    total?: number;
    weak_areas?: string[];
    items?: Array<{ id: string; given: string; correct_answer: string; is_correct: boolean; explanation: string }>;
  };
  score?: number | null;
  status: string;
  created_at?: string | null;
}

export interface AICoverLetterItem {
  id: string;
  job_id?: string | null;
  resume_id?: string | null;
  company_name: string;
  job_title: string;
  content_markdown: string;
  status: string;
  updated_at?: string | null;
}

export interface StreamAIEvent {
  type: "message_start" | "tool_started" | "tool_result" | "source" | "text_delta" | "message_complete" | "cancelled" | "error";
  request_id?: string;
  conversation_id?: string;
  agent_id?: string;
  agent_name?: string;
  tool?: string;
  delta?: string;
  error?: string;
  low_confidence?: boolean;
  sources?: AIMessageItem["sources"];
  result?: {
    conversation_id: string;
    conversation_title: string;
    agent_id?: string;
    agent_name?: string;
    message: AIMessageItem;
    tool_used?: string | null;
    tools_used?: string[];
    estimated_cost_usd?: number;
    truncated?: boolean;
    finish_reason?: string;
    memory_suggestions?: Array<{
      category: string;
      memory_key: string;
      memory_value: string;
      provenance: string;
      confidence: number;
    }>;
  };
}

export async function streamUnifiedAiChat(
  payload: { message: string; conversation_id?: string | null; agent_id?: string | null; request_id?: string | null },
  onEvent: (event: StreamAIEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_V1}/ai/chat/stream`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message: payload.message,
      conversation_id: payload.conversation_id || null,
      agent_id: payload.agent_id || "orchestrator",
      request_id: payload.request_id || null,
    }),
  });

  if (!res.ok || !res.body) {
    let detail = `MHAstry AI stream failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = String(errBody.detail);
    } catch {
      // keep default status text
    }
    throw new ApiError(res.status, detail);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const emitLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const rawJson = trimmed.slice(5).trim();
    if (!rawJson) return;
    try {
      onEvent(JSON.parse(rawJson) as StreamAIEvent);
    } catch {
      // ignore partial chunk
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) emitLine(line);
  }
  if (buffer.trim()) emitLine(buffer);
}

export function isRecruiterAccount(user: AuthUser | null): boolean {
  if (!user) return false;
  if (user.active_roles.some((r) => r === "recruiter" || r === "employer_admin")) return true;
  if (user.pending_role_requests?.some((r) => (r.requested_role === "recruiter" || r.requested_role === "employer_admin") && r.status === "pending")) return true;
  return user.account_type === "recruiter" || user.account_type === "employer";
}

export function isAdminAccount(user: AuthUser | null): boolean {
  if (!user) return false;
  return user.active_roles.some((r) => r === "admin" || r === "platform_admin");
}
