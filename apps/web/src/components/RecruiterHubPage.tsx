"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BriefcaseBusiness,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  LayoutDashboard,
  Mail,
  MessageSquareText,
  Phone,
  PlusCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  API_V1,
  ApiError,
  apiFetch,
  type ApplicationRequirements,
  type ApplicationSnapshot,
  type CustomQuestionItem,
  DEFAULT_APPLICATION_REQUIREMENTS,
  getStoredToken,
  isAdminAccount,
  isRecruiterAccount,
} from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import { useRealtimeTopics } from "@/lib/realtime";
import { ApplicationRequirementsBuilder } from "@/components/ApplicationRequirementsBuilder";
import { RecruiterOpportunitiesPanel } from "@/components/RecruiterOpportunitiesPanel";

interface RecruiterDashboardData {
  organization: { id: string; name: string; verification_status: string };
  pending_verification: boolean;
  active_jobs: number;
  total_jobs: number;
  active_opportunities?: number;
  total_opportunities?: number;
  total_applications: number;
  submitted?: number;
  under_review?: number;
  shortlisted: number;
  interviews: number;
  selected: number;
  jobs: Array<{
    id: string;
    slug?: string;
    title: string;
    employment_type?: string;
    status: string;
    verification_status: string;
    city?: string | null;
    work_mode: string;
    applicants_count?: number;
  }>;
}

interface ApplicantRow {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone?: string | null;
  headline?: string | null;
  status: string;
  resume_id?: string | null;
  resume_version_id?: string | null;
  resume_title?: string | null;
  ats_score?: number | null;
  application_snapshot?: ApplicationSnapshot;
  answers?: Array<{ question_id?: string | null; question: string; answer: string }>;
  submitted_at: string;
}

interface AiShortlistCandidate {
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  status: string;
  ats_score: number;
  stored_ats_score?: number | null;
  eligibility_passed: boolean;
  eligibility_reasons: string[];
  matched_keywords: string[];
  missing_keywords: string[];
  qualifies: boolean;
  recommended_action: string;
  fairness_note: string;
}

interface AiShortlistResponse {
  job_id: string;
  job_title: string;
  min_ats_score: number;
  keywords_used: string[];
  total_applicants: number;
  qualifying_count: number;
  newly_shortlisted: number;
  apply_shortlist: boolean;
  candidates: AiShortlistCandidate[];
}

const STAGES = [
  { value: "under_review", label: "Under Review" },
  { value: "shortlisted", label: "Shortlisted (Next Step)" },
  { value: "assessment", label: "Assessment Round" },
  { value: "interview", label: "Interview Stage" },
  { value: "selected", label: "Selected / Offer" },
  { value: "rejected", label: "Not Selected" },
];

export type RecruiterRouteTab = "overview" | "post-job" | "opportunities" | "applicants" | "screening" | "verification";

export default function RecruiterHubPage({ routeTab = "overview" }: { routeTab?: RecruiterRouteTab }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const tab = routeTab;
  const [dash, setDash] = useState<RecruiterDashboardData | null>(null);
  const [applicants, setApplicants] = useState<ApplicantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Job creation state (full role, eligibility, skills, salary, screening questions)
  const [jobTitle, setJobTitle] = useState("");
  const [jobDesc, setJobDesc] = useState("");
  const [responsibilities, setResponsibilities] = useState("");
  const [employmentType, setEmploymentType] = useState("full_time");
  const [jobCity, setJobCity] = useState("Bengaluru");
  const [jobMode, setJobMode] = useState("hybrid");
  const [educationCriteria, setEducationCriteria] = useState("");
  const [minCgpa, setMinCgpa] = useState("");
  const [gradYearsCsv, setGradYearsCsv] = useState("2025, 2026");
  const [expMonths, setExpMonths] = useState("0");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [skillsCsv, setSkillsCsv] = useState("");
  const [prefSkillsCsv, setPrefSkillsCsv] = useState("");
  const [appRequirements, setAppRequirements] = useState<ApplicationRequirements>(
    DEFAULT_APPLICATION_REQUIREMENTS
  );
  const [customQuestions, setCustomQuestions] = useState<CustomQuestionItem[]>([
    {
      question_text: "Why are you interested in this role?",
      question_type: "long_answer",
      options: [],
      is_required: true,
      display_order: 0,
    },
  ]);

  // Applicant review & reply state
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyStage, setReplyStage] = useState("shortlisted");
  const [replyMessage, setReplyMessage] = useState("");

  // Interview scheduling state
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [interviewTitle, setInterviewTitle] = useState("Technical Interview");
  const [interviewAt, setInterviewAt] = useState("");
  const [interviewLink, setInterviewLink] = useState("");

  // Company setup & verification state
  const [needsOrgSetup, setNeedsOrgSetup] = useState(false);

  // HR AI Resume Shortlist state
  const [shortlistJobId, setShortlistJobId] = useState("");
  const [shortlistMinScore, setShortlistMinScore] = useState(65);
  const [shortlistKeywords, setShortlistKeywords] = useState("");
  const [shortlistLoading, setShortlistLoading] = useState(false);
  const [shortlistResult, setShortlistResult] = useState<AiShortlistResponse | null>(null);
  const [orgName, setOrgName] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [regRef, setRegRef] = useState("");
  const [docNotes, setDocNotes] = useState("");

  const handlePanelNotice = useCallback((m: string) => {
    setError("");
    setNotice(m);
  }, []);

  const handlePanelError = useCallback((m: string) => {
    setNotice("");
    setError(m);
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [d, apps] = await Promise.all([
        apiFetch<RecruiterDashboardData>("/recruiter/dashboard"),
        apiFetch<ApplicantRow[]>("/recruiter/applicants").catch(() => []),
      ]);
      setDash(d);
      setNeedsOrgSetup(false);
      setApplicants(apps);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNeedsOrgSetup(true);
      } else {
        setError(err instanceof Error ? err.message : "Could not load Recruiter Hub.");
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useRealtimeTopics(dash?.organization?.id ? [`org:${dash.organization.id}`] : [], (msg) => {
    if (msg.event === "applicant.received") {
      setNotice(`New application received from ${String(msg.payload?.candidate_name || "a candidate")} for ${String(msg.payload?.job_title || "your job")}!`);
      void loadAll();
    } else if (["application.updated", "job.updated", "interview.scheduled"].includes(msg.event)) {
      void loadAll();
    }
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function init() {
      try {
        const [d, apps] = await Promise.all([
          apiFetch<RecruiterDashboardData>("/recruiter/dashboard"),
          apiFetch<ApplicantRow[]>("/recruiter/applicants").catch(() => []),
        ]);
        if (!active) return;
        setDash(d);
        setNeedsOrgSetup(false);
        setApplicants(apps);
      } catch (err) {
        if (active) {
          if (err instanceof ApiError && err.status === 404) {
            setNeedsOrgSetup(true);
          } else {
            setError(err instanceof Error ? err.message : "Could not load Recruiter Hub.");
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user]);

  async function createJob(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const gradYears = gradYearsCsv
        .split(",")
        .map((y) => Number(y.trim()))
        .filter((y) => Number.isFinite(y) && y >= 2000);
      const eligibilityRules: Record<string, unknown> = {};
      if (minCgpa.trim()) eligibilityRules.min_cgpa = Number(minCgpa);

      const parsedMinSal = salaryMin.trim() ? Number(salaryMin) : null;
      const parsedMaxSal = salaryMax.trim() ? Number(salaryMax) : null;
      if (parsedMinSal !== null && (Number.isNaN(parsedMinSal) || parsedMinSal < 0 || parsedMinSal > 1_000_000_000)) {
        setError("Minimum salary must be between 0 and 1,000,000,000.");
        return;
      }
      if (parsedMaxSal !== null && (Number.isNaN(parsedMaxSal) || parsedMaxSal < 0 || parsedMaxSal > 1_000_000_000)) {
        setError("Maximum salary must be between 0 and 1,000,000,000.");
        return;
      }
      if (parsedMinSal !== null && parsedMaxSal !== null && parsedMaxSal < parsedMinSal) {
        setError("Maximum salary must be greater than or equal to minimum salary.");
        return;
      }

      await apiFetch("/recruiter/jobs", {
        method: "POST",
        body: JSON.stringify({
          title: jobTitle.trim(),
          description: jobDesc.trim(),
          responsibilities: responsibilities.trim() || null,
          education_criteria: educationCriteria.trim() || null,
          employment_type: employmentType,
          work_mode: jobMode,
          city: jobCity.trim() || null,
          experience_min_months: Number(expMonths) || 0,
          salary_min: parsedMinSal,
          salary_max: parsedMaxSal,
          graduation_years: gradYears,
          eligibility_rules: eligibilityRules,
          required_skills: skillsCsv.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_skills: prefSkillsCsv.split(",").map((s) => s.trim()).filter(Boolean),
          application_requirements: appRequirements,
          custom_questions: customQuestions.map((q, idx) => ({
            ...q,
            display_order: idx,
          })),
          screening_questions: customQuestions.map((q) => q.question_text).filter(Boolean),
          publish_immediately: true,
        }),
      });
      setJobTitle("");
      setJobDesc("");
      setResponsibilities("");
      setSkillsCsv("");
      setPrefSkillsCsv("");
      setNotice("Requisition published and is now visible on the Candidate Portal.");
      await loadAll();
      router.push("/recruiter");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create job.");
    }
  }

  async function deleteJob(jobId: string, title: string) {
    if (!window.confirm(`Delete requisition "${title}" and its associated applicants?`)) return;
    setError("");
    setNotice("");
    try {
      await apiFetch(`/recruiter/jobs/${jobId}`, { method: "DELETE" });
      setNotice(`Requisition "${title}" deleted.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete job requisition.");
    }
  }

  async function sendApplicantReply(applicationId: string) {
    setError("");
    setNotice("");
    try {
      await apiFetch(`/recruiter/applications/${applicationId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({
          status: replyStage,
          note: replyMessage.trim() || null,
        }),
      });
      setReplyTargetId(null);
      setReplyMessage("");
      setNotice("Candidate stage updated and notification email dispatched.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reply.");
    }
  }

  async function runAiShortlist(applyShortlist: boolean) {
    const activeJobId = shortlistJobId || dash?.jobs?.[0]?.id || "";
    if (!activeJobId) {
      setError("Please select a job requisition to execute AI resume shortlisting.");
      return;
    }
    setShortlistLoading(true);
    setError("");
    setNotice("");
    try {
      const keywords = shortlistKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await apiFetch<AiShortlistResponse>(`/recruiter/jobs/${activeJobId}/ai-shortlist`, {
        method: "POST",
        body: JSON.stringify({
          min_ats_score: shortlistMinScore,
          keywords,
          apply_shortlist: applyShortlist,
        }),
      });
      setShortlistResult(res);
      if (applyShortlist) {
        setNotice(
          res.newly_shortlisted > 0
            ? `${res.newly_shortlisted} qualifying candidate${res.newly_shortlisted === 1 ? "" : "s"} shortlisted for ${res.job_title}. Individual notifications have been queued.`
            : `No additional candidates in Submitted or Under Review status met the ATS ≥ ${res.min_ats_score}/100 threshold.`
        );
        await loadAll();
      } else {
        setNotice(
          `Evaluated ${res.total_applicants} applicant${res.total_applicants === 1 ? "" : "s"} for ${res.job_title}. ${res.qualifying_count} satisfy the ATS ≥ ${res.min_ats_score} and mandatory eligibility criteria.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete AI resume shortlisting.");
    } finally {
      setShortlistLoading(false);
    }
  }

  async function downloadCandidateResume(applicationId: string, candidateName: string) {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_V1}/recruiter/applicants/${applicationId}/resume/download`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Could not fetch resume (${res.status})`);
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const fallbackName = `${candidateName.replace(/[^a-zA-Z0-9_-]+/g, "-")}-resume.md`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || fallbackName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download candidate resume.");
    }
  }

  async function scheduleInterview(applicationId: string) {
    if (!interviewAt) {
      setError("Pick a date and time for the interview.");
      return;
    }
    const parsedDt = new Date(interviewAt);
    if (Number.isNaN(parsedDt.getTime())) {
      setError("Enter a valid interview date and time.");
      return;
    }
    if (interviewLink.trim() && !/^https?:\/\//i.test(interviewLink.trim())) {
      setError("Meeting link must start with http:// or https://.");
      return;
    }
    setError("");
    setNotice("");
    try {
      const qs = new URLSearchParams({
        title: interviewTitle.trim() || "Interview",
        scheduled_at: parsedDt.toISOString(),
        meeting_link: interviewLink.trim(),
      });
      await apiFetch(`/recruiter/applications/${applicationId}/interviews?${qs.toString()}`, {
        method: "POST",
      });
      setSchedulingId(null);
      setInterviewLink("");
      setNotice("Interview scheduled and emailed to candidate.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not schedule interview.");
    }
  }

  async function submitVerification(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiFetch("/recruiter/company/verification", {
        method: "POST",
        body: JSON.stringify({
          registration_ref: regRef.trim(),
          document_notes: docNotes.trim(),
        }),
      });
      setNotice("Company verification submitted.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit verification.");
    }
  }

  async function registerOrganization(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiFetch("/organizations", {
        method: "POST",
        body: JSON.stringify({
          kind: "employer",
          name: orgName.trim(),
          website: orgWebsite.trim() || null,
          official_email: user?.email,
        }),
      });
      setNotice("Company registered.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register company.");
    }
  }

  if (authLoading) {
    return <div className="mx-auto max-w-6xl px-4 py-10"><div className="h-72 animate-pulse rounded-3xl bg-white" /></div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8">
          <Building2 className="mx-auto h-10 w-10 text-[#075BCC]" />
          <h1 className="mt-3 text-2xl font-extrabold text-[#061A48]">Recruiter Hub</h1>
          <p className="mt-1 text-sm text-[#5A6B8C]">
            Sign in with your professional company email to post jobs, review applicants, and reply.
          </p>
          <Link
            href="/recruiter/login?next=/recruiter"
            className="mastry-ribbon-gradient mt-5 inline-block rounded-xl px-5 py-2.5 text-sm font-bold text-white"
          >
            Sign in as Recruiter
          </Link>
        </div>
      </div>
    );
  }

  if (!isRecruiterAccount(user) && !isAdminAccount(user)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 space-y-3">
          <Building2 className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="text-xl font-extrabold text-[#061A48]">Recruiter Access Required</h1>
          <p className="text-sm text-[#5A6B8C]">
            You are signed in with a candidate account ({user.email}). Open your Candidate Hub to browse opportunities and track applications.
          </p>
          <Link href="/dashboard" className="mastry-ribbon-gradient inline-block rounded-xl px-5 py-2.5 text-sm font-bold text-white">
            Go to Candidate Hub
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Naukri Employer Zone Left Navigation Rail */}
        <aside className="w-full shrink-0 space-y-4 lg:sticky lg:top-24 lg:w-64">
          <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#121224] text-base font-extrabold text-[#F6D67B]">
                {(dash?.organization.name || "C")[0]?.toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#121224]">
                  {dash?.organization.name || "Employer Zone"}
                </p>
                <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#275DF5]">
                  {dash?.organization.verification_status === "verified" ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : (
                    <ShieldAlert className="h-3 w-3 text-amber-600" />
                  )}
                  {dash?.organization.verification_status || "Employer"}
                </span>
              </div>
            </div>

            <Link
              href="/recruiter/post-job"
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#275DF5] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4]"
            >
              <PlusCircle className="h-4 w-4" />
              Post a New Job
            </Link>

            <nav className="mt-5 space-y-1 border-t border-[#F0F1F6] pt-4" aria-label="Employer navigation">
              {(
                [
                  { k: "overview", label: "Dashboard", href: "/recruiter", icon: LayoutDashboard },
                  { k: "opportunities", label: "Programs & Events", href: "/recruiter/opportunities", icon: Trophy },
                  {
                    k: "applicants",
                    label: "Manage Applicants",
                    href: "/recruiter/applicants",
                    icon: Users,
                    badge: applicants.length,
                  },
                  {
                    k: "screening",
                    label: "AI Talent Screening",
                    href: "/recruiter/screening",
                    icon: Sparkles,
                  },
                  {
                    k: "verification",
                    label: "Company Verification",
                    href: "/recruiter/verification",
                    icon: ShieldCheck,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.k;
                return (
                  <Link
                    key={item.k}
                    href={item.href}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#EEF4FF] font-bold text-[#275DF5]"
                        : "text-[#474D6A] hover:bg-[#F7F8FA] hover:text-[#121224]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {"badge" in item && typeof item.badge === "number" && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                          active ? "bg-[#275DF5] text-white" : "bg-[#F0F1F6] text-[#474D6A]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-4 space-y-1 border-t border-[#F0F1F6] pt-4">
              <Link
                href="/ai?agent=hiring-insights&prompt=Summarize%20my%20organization%20hiring%20pipeline%20and%20suggest%20next%20steps"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#121224] hover:bg-[#FFF8F1]"
              >
                <Sparkles className="h-4 w-4 text-[#E0B03C]" />
                MHAstry AI Assistant
              </Link>
              <Link
                href="/community"
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#474D6A] hover:bg-[#F7F8FA]"
              >
                <MessageSquareText className="h-4 w-4" />
                Community Forum
              </Link>
            </div>
          </div>

          <div className="hidden rounded-2xl border border-[#E7E7F1] bg-gradient-to-br from-[#EEF4FF] to-[#FFF8F1] p-4 lg:block">
            <p className="text-xs font-extrabold text-[#121224]">AI Talent Screening</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#474D6A]">
              Rank applicants by ATS score and key criteria with full human oversight.
            </p>
            <Link
              href="/recruiter/screening"
              className="mt-3 inline-flex items-center text-xs font-bold text-[#275DF5] hover:underline"
            >
              Open Screening →
            </Link>
          </div>
        </aside>

        {/* Main Employer Workspace Content */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Top Context Header */}
          <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#275DF5]">
              Employer Zone · {user.email}
            </p>
            <h1 className="mt-0.5 text-xl font-extrabold text-[#121224] sm:text-2xl">
              {tab === "overview"
                ? dash?.organization.name || "Hiring Dashboard"
                : tab === "post-job"
                  ? "Publish Job Requisition"
                  : tab === "opportunities"
                    ? "Programs & Events"
                    : tab === "applicants"
                      ? "Manage Applicants"
                      : tab === "screening"
                        ? "AI Talent Screening"
                        : "Company Verification"}
            </h1>
          </div>

          {dash?.pending_verification && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">Email verification required</p>
                <p className="mt-0.5">
                  Complete verification at{" "}
                  <Link href={`/verify-email?email=${encodeURIComponent(user.email)}`} className="font-bold underline">
                    Verify Email
                  </Link>{" "}
                  to activate job publishing across the candidate portal.
                </p>
              </div>
            </div>
          )}

          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl border border-[#E7E7F1] bg-white" />
          ) : needsOrgSetup ? (
            <form onSubmit={registerOrganization} className="space-y-4 rounded-2xl border border-[#E7E7F1] bg-white p-6">
              <h2 className="text-base font-extrabold text-[#121224]">Register Your Organization</h2>
              <p className="text-xs text-[#474D6A]">
                Complete your company profile to begin publishing verified requisitions.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  minLength={2}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Registered company name"
                  className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 text-sm outline-none focus:border-[#275DF5]"
                />
                <input
                  type="url"
                  value={orgWebsite}
                  onChange={(e) => setOrgWebsite(e.target.value)}
                  placeholder="https://yourcompany.com"
                  className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 text-sm outline-none focus:border-[#275DF5]"
                />
              </div>
              <button type="submit" className="rounded-full bg-[#275DF5] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#1E4AD4]">
                Create Organization
              </button>
            </form>
          ) : tab === "overview" ? (
            <div className="space-y-5">
              {/* Clickable Naukri Employer KPI Strip */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  { label: "Active Jobs", val: dash?.active_jobs ?? 0, href: "/recruiter/post-job", icon: BriefcaseBusiness, tone: "bg-[#EEF4FF] text-[#275DF5]" },
                  { label: "Live Programs", val: dash?.active_opportunities ?? 0, href: "/recruiter/opportunities", icon: Trophy, tone: "bg-[#FDF6E3] text-[#9A6F00]" },
                  { label: "Applications", val: dash?.total_applications ?? 0, href: "/recruiter/applicants", icon: Users, tone: "bg-[#F5F0FF] text-[#6B46C1]" },
                  { label: "Shortlisted", val: dash?.shortlisted ?? 0, href: "/recruiter/applicants", icon: CheckCircle2, tone: "bg-[#EDFBF4] text-[#0E8A55]" },
                  { label: "Interviews", val: dash?.interviews ?? 0, href: "/recruiter/applicants", icon: Calendar, tone: "bg-[#FFF3E6] text-[#D96B27]" },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <Link
                      key={kpi.label}
                      href={kpi.href}
                      className="naukri-card group flex items-center justify-between rounded-2xl p-4"
                    >
                      <div>
                        <p className="text-[11px] font-semibold text-[#474D6A] group-hover:text-[#275DF5]">{kpi.label}</p>
                        <p className="mt-1 font-mono text-2xl font-extrabold text-[#121224]">{kpi.val}</p>
                      </div>
                      <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${kpi.tone}`}>
                        <Icon className="h-5 w-5" />
                      </span>
                    </Link>
                  );
                })}
              </div>

              {/* Hiring Pipeline Funnel */}
              <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#121224]">Hiring Pipeline</h2>
                    <p className="text-[11px] text-[#717B9E]">Live stage breakdown across all active requisitions.</p>
                  </div>
                  <Link href="/recruiter/screening" className="text-xs font-bold text-[#275DF5] hover:underline">
                    Run AI Screening →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {[
                    { label: "New / Submitted", val: dash?.submitted ?? 0, bar: "bg-[#275DF5]" },
                    { label: "Under Review", val: dash?.under_review ?? 0, bar: "bg-[#6B46C1]" },
                    { label: "Shortlisted", val: dash?.shortlisted ?? 0, bar: "bg-[#0E8A55]" },
                    { label: "Interview", val: dash?.interviews ?? 0, bar: "bg-[#D96B27]" },
                    { label: "Selected", val: dash?.selected ?? 0, bar: "bg-[#E0B03C]" },
                  ].map((s) => (
                    <div key={s.label} className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] p-3">
                      <div className={`h-1 w-8 rounded-full ${s.bar}`} />
                      <p className="mt-2 font-mono text-lg font-extrabold text-[#121224]">{s.val}</p>
                      <p className="text-[11px] font-medium text-[#474D6A]">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Manage Jobs Table (Naukri Employer Style) */}
              <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1F6] pb-4">
                  <div>
                    <h2 className="text-base font-extrabold text-[#121224]">Organization Requisitions</h2>
                    <p className="text-xs text-[#717B9E]">Track active roles, verification status, and applicant counts.</p>
                  </div>
                  {(dash?.jobs || []).length > 0 && (
                    <Link
                      href="/recruiter/post-job"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF4FF] px-4 py-2 text-xs font-bold text-[#275DF5] hover:bg-[#DCE8FF]"
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Post Job
                    </Link>
                  )}
                </div>

                {(dash?.jobs || []).length === 0 ? (
                  <div className="py-10 text-center">
                    <BriefcaseBusiness className="mx-auto h-8 w-8 text-[#717B9E]" />
                    <p className="mt-2 text-sm font-bold text-[#121224]">No requisitions published yet</p>
                    <p className="mt-1 text-xs text-[#717B9E]">Publish your first verified role to start receiving structured applications.</p>
                    <Link
                      href="/recruiter/post-job"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E4AD4]"
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Post First Job
                    </Link>
                  </div>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#F0F1F6] text-[10px] font-bold uppercase tracking-wider text-[#717B9E]">
                          <th className="py-3 pr-3">Role</th>
                          <th className="py-3 pr-3">Mode</th>
                          <th className="py-3 pr-3">Applicants</th>
                          <th className="py-3 pr-3">Status</th>
                          <th className="py-3 pr-3">Verification</th>
                          <th className="py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F1F6]">
                        {dash?.jobs.map((j) => (
                          <tr key={j.id} className="hover:bg-[#F7F8FA]/60">
                            <td className="py-3.5 pr-3">
                              <p className="font-bold text-[#121224]">{j.title}</p>
                              <p className="text-[11px] text-[#717B9E]">
                                {j.city || "India"}
                                {j.employment_type ? ` · ${j.employment_type.replace("_", " ")}` : ""}
                              </p>
                            </td>
                            <td className="py-3.5 pr-3 capitalize text-[#474D6A]">{j.work_mode}</td>
                            <td className="py-3.5 pr-3">
                              <Link
                                href="/recruiter/applicants"
                                className="inline-flex items-center rounded-full bg-[#F5F0FF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#6B46C1] hover:bg-[#EAE0FF]"
                              >
                                {j.applicants_count ?? 0}
                              </Link>
                            </td>
                            <td className="py-3.5 pr-3">
                              <span className="rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#275DF5]">
                                {j.status}
                              </span>
                            </td>
                            <td className="py-3.5 pr-3">
                              <span className="rounded-full bg-[#F7F8FA] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#474D6A]">
                                {j.verification_status}
                              </span>
                            </td>
                            <td className="py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                {j.status === "published" && (
                                  <Link
                                    href={`/jobs/${j.slug || j.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-[#E7E7F1] bg-white px-3 py-1 font-bold text-[#275DF5] hover:border-[#275DF5]"
                                  >
                                    View <ExternalLink className="h-3 w-3" />
                                  </Link>
                                )}
                                <Link
                                  href="/recruiter/applicants"
                                  className="rounded-full bg-[#121224] px-3 py-1 font-bold text-white hover:bg-[#275DF5]"
                                >
                                  Review
                                </Link>
                                <button
                                  type="button"
                                  aria-label={`Delete ${j.title}`}
                                  onClick={() => void deleteJob(j.id, j.title)}
                                  className="rounded-full border border-[#E7E7F1] p-1.5 text-[#717B9E] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
      ) : tab === "post-job" ? (
        <form onSubmit={createJob} className="space-y-5 rounded-2xl border border-[#E7E7F1] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#061A48]">
                Publish Job Requisition
              </h2>
              <p className="text-xs text-[#5A6B8C]">
                Specify role scope, mandatory eligibility criteria, required competencies, compensation range, and screening questions.
              </p>
            </div>
            <Link
              href="/ai?agent=jd-assistant&prompt=Draft%20a%20clear%20job%20description%20with%20responsibilities%20and%20skills%20for%20our%20open%20role"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#079BEA] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" /> Draft JD with MHAstry AI
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              minLength={3}
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Role Title (e.g. Full-Stack Engineer)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-2.5 py-2.5 text-xs font-semibold"
              >
                <option value="full_time">Full Time</option>
                <option value="internship">Internship</option>
                <option value="contract">Contract</option>
                <option value="part_time">Part Time</option>
              </select>
              <select
                value={jobMode}
                onChange={(e) => setJobMode(e.target.value)}
                className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-2.5 py-2.5 text-xs font-semibold"
              >
                <option value="hybrid">Hybrid</option>
                <option value="onsite">Onsite</option>
                <option value="remote">Remote</option>
              </select>
              <input
                value={jobCity}
                onChange={(e) => setJobCity(e.target.value)}
                placeholder="City"
                className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-2.5 py-2.5 text-xs"
              />
            </div>
          </div>

          <textarea
            required
            minLength={20}
            rows={4}
            value={jobDesc}
            onChange={(e) => setJobDesc(e.target.value)}
            placeholder="Role summary & description (min 20 characters)"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5 text-sm"
          />

          <textarea
            rows={3}
            value={responsibilities}
            onChange={(e) => setResponsibilities(e.target.value)}
            placeholder="Key responsibilities (optional)"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3.5 text-sm"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={skillsCsv}
              onChange={(e) => setSkillsCsv(e.target.value)}
              placeholder="Required skills (e.g. Python, React, SQL)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm"
            />
            <input
              value={prefSkillsCsv}
              onChange={(e) => setPrefSkillsCsv(e.target.value)}
              placeholder="Preferred skills (optional)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            <input
              value={educationCriteria}
              onChange={(e) => setEducationCriteria(e.target.value)}
              placeholder="Eligibility (e.g. B.Tech / MCA)"
              className="sm:col-span-2 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-xs"
            />
            <input
              type="number"
              min={0}
              max={10}
              step="0.1"
              value={minCgpa}
              onChange={(e) => setMinCgpa(e.target.value)}
              placeholder="Min CGPA"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-xs"
            />
            <input
              value={gradYearsCsv}
              onChange={(e) => setGradYearsCsv(e.target.value)}
              placeholder="Batches (2025, 2026)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-xs"
            />
            <input
              type="number"
              min={0}
              max={600}
              value={expMonths}
              onChange={(e) => setExpMonths(e.target.value)}
              placeholder="Min Exp (mos)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="number"
              min={0}
              max={1000000000}
              value={salaryMin}
              onChange={(e) => setSalaryMin(e.target.value)}
              placeholder="Min Salary (INR / year or month)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm"
            />
            <input
              type="number"
              min={0}
              max={1000000000}
              value={salaryMax}
              onChange={(e) => setSalaryMax(e.target.value)}
              placeholder="Max Salary (INR)"
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm"
            />
          </div>

          <ApplicationRequirementsBuilder
            requirements={appRequirements}
            onChangeRequirements={setAppRequirements}
            questions={customQuestions}
            onChangeQuestions={setCustomQuestions}
          />

          <button type="submit" className="rounded-full bg-[#275DF5] px-7 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4]">
            Publish Requisition
          </button>
        </form>
      ) : tab === "opportunities" ? (
        <RecruiterOpportunitiesPanel
          organizationId={dash?.organization.id}
          organizationName={dash?.organization.name}
          onNotice={handlePanelNotice}
          onError={handlePanelError}
        />
      ) : tab === "screening" ? (
        <div className="space-y-5">
          {/* Dedicated AI Resume Shortlisting Page */}
          {!dash || dash.jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CFD6EA] bg-white p-10 text-center text-sm text-[#474D6A]">
              <Sparkles className="mx-auto h-8 w-8 text-[#275DF5]" />
              <p className="mt-2 font-bold text-[#121224]">Publish a requisition first to run AI Talent Screening.</p>
              <Link
                href="/recruiter/post-job"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-5 py-2 text-xs font-bold text-white"
              >
                <PlusCircle className="h-3.5 w-3.5" /> Post a Job
              </Link>
            </div>
          ) : (
            <section className="rounded-3xl border border-[#DCE6F5] bg-gradient-to-br from-[#061A48] via-[#0A2B6E] to-[#075BCC] p-5 text-white shadow-sm sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F4D06F]">
                    <Sparkles className="h-3.5 w-3.5" /> AI Talent Screening
                  </div>
                  <h2 className="text-lg font-extrabold">Rank &amp; Shortlist Candidates by ATS Alignment &amp; Key Criteria</h2>
                  <p className="text-xs text-blue-100">
                    Advisory evaluation only. Mandatory eligibility criteria are verified independently from keyword alignment, and no candidate is automatically rejected.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-12">
                <label className="sm:col-span-4 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">Job Posting</span>
                  <select
                    value={shortlistJobId || dash.jobs[0]?.id || ""}
                    onChange={(e) => {
                      setShortlistJobId(e.target.value);
                      setShortlistResult(null);
                    }}
                    className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs font-semibold text-[#061A48] focus:outline-none"
                  >
                    {dash.jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                    Additional Keywords (Optional, Comma-Separated)
                  </span>
                  <input
                    type="text"
                    value={shortlistKeywords}
                    onChange={(e) => setShortlistKeywords(e.target.value)}
                    placeholder="e.g. Spring Boot, PostgreSQL, Docker, REST"
                    className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-xs text-[#061A48] placeholder:text-[#7D8CA8] focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-3 space-y-1">
                  <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-blue-100">
                    <span>Min ATS Score</span>
                    <span className="font-mono text-[#F4D06F]">{shortlistMinScore}</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={95}
                    step={5}
                    value={shortlistMinScore}
                    onChange={(e) => setShortlistMinScore(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E0B03C]"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={shortlistLoading}
                  onClick={() => void runAiShortlist(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E0B03C] px-4 py-2 text-xs font-extrabold text-[#061A48] hover:bg-[#ECC154] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {shortlistLoading ? "Evaluating Applicants…" : "Evaluate & Rank Applicants"}
                </button>
                {shortlistResult && shortlistResult.qualifying_count > 0 && (
                  <button
                    type="button"
                    disabled={shortlistLoading}
                    onClick={() => void runAiShortlist(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm &amp; Shortlist Qualifying ({shortlistResult.qualifying_count})
                  </button>
                )}
              </div>

              {shortlistResult && (
                <div className="mt-4 overflow-x-auto rounded-2xl bg-white p-3 text-[#061A48]">
                  {shortlistResult.candidates.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[#5A6B8C]">
                      No submitted applications are available for this requisition.
                    </p>
                  ) : (
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E5ECF7] text-[10px] font-bold uppercase tracking-wider text-[#5A6B8C]">
                          <th className="px-2 py-2">Candidate</th>
                          <th className="px-2 py-2">ATS Match</th>
                          <th className="px-2 py-2">Eligibility</th>
                          <th className="px-2 py-2">Matched Keywords</th>
                          <th className="px-2 py-2">Missing Keywords</th>
                          <th className="px-2 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF3FB]">
                        {shortlistResult.candidates.map((c) => (
                          <tr key={c.application_id}>
                            <td className="px-2 py-2.5">
                              <p className="font-bold text-[#061A48]">{c.candidate_name}</p>
                              <p className="text-[11px] text-[#5A6B8C]">{c.candidate_email}</p>
                            </td>
                            <td className="px-2 py-2.5">
                              <span
                                className={`inline-block rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                                  c.ats_score >= shortlistResult.min_ats_score
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                              >
                                {c.ats_score}/100
                              </span>
                            </td>
                            <td className="px-2 py-2.5">
                              <span
                                title={c.eligibility_reasons.join(" · ")}
                                className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  c.eligibility_passed
                                    ? "bg-blue-50 text-[#075BCC]"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {c.eligibility_passed ? "Eligible" : "Check Criteria"}
                              </span>
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                {c.matched_keywords.length === 0 ? (
                                  <span className="text-[#7D8CA8]">—</span>
                                ) : (
                                  c.matched_keywords.slice(0, 6).map((kw) => (
                                    <span
                                      key={kw}
                                      className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                                    >
                                      {kw}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                {c.missing_keywords.length === 0 ? (
                                  <span className="text-[#7D8CA8]">None</span>
                                ) : (
                                  c.missing_keywords.slice(0, 5).map((kw) => (
                                    <span
                                      key={kw}
                                      className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                                    >
                                      {kw}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2.5">
                              <span className="rounded bg-[#EFF7FF] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#075BCC]">
                                {c.status.replace("_", " ")}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      ) : tab === "applicants" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E7F1] bg-gradient-to-r from-[#EEF4FF] to-white px-5 py-3.5">
            <p className="text-xs font-semibold text-[#121224]">
              Want to rank applicants automatically by ATS score &amp; JD keywords?
            </p>
            <Link
              href="/recruiter/screening"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1E4AD4]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Open AI Talent Screening →
            </Link>
          </div>

          {applicants.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#C7D7EE] bg-white p-8 text-center text-sm text-[#5A6B8C]">
              <Users className="mx-auto h-7 w-7 text-[#075BCC]" />
              <p className="mt-2">No applications have been submitted yet.</p>
            </div>
          ) : (
            applicants.map((a) => (
              <div key={a.id} className="rounded-2xl border border-[#DCE6F5] bg-white p-5 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-extrabold text-[#061A48]">{a.candidate_name}</p>
                      <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-[#075BCC]">
                        {a.status.replace("_", " ")}
                      </span>
                      {typeof a.ats_score === "number" && (
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                          ATS {a.ats_score}/100
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5A6B8C]">
                      Applied for <strong className="text-[#061A48]">{a.job_title}</strong>
                    </p>
                    <div className="flex flex-wrap gap-3 text-xs text-[#495A7A]">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-[#075BCC]" /> {a.candidate_email}
                      </span>
                      {a.candidate_phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-[#079BEA]" /> {a.candidate_phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void downloadCandidateResume(a.id, a.candidate_name)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs font-bold text-[#061A48] hover:bg-[#EFF7FF]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#075BCC]" /> Resume
                    </button>
                    <button
                      type="button"
                      disabled={a.status === "withdrawn"}
                      title={a.status === "withdrawn" ? "Candidate withdrew this application" : undefined}
                      onClick={() => {
                        setReplyTargetId(replyTargetId === a.id ? null : a.id);
                        setReplyStage(
                          a.status === "submitted" || !STAGES.some((s) => s.value === a.status)
                            ? "shortlisted"
                            : a.status
                        );
                      }}
                      className="mastry-ribbon-gradient inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" /> Review &amp; Reply
                    </button>
                    <button
                      type="button"
                      disabled={a.status === "withdrawn" || a.status === "rejected"}
                      onClick={() => setSchedulingId(schedulingId === a.id ? null : a.id)}
                      className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs font-bold text-[#075BCC] hover:bg-[#EFF7FF] disabled:opacity-40"
                    >
                      Schedule Interview
                    </button>
                  </div>
                </div>

                {/* Submitted Candidate Profile Snapshot */}
                {a.application_snapshot && (
                  <div className="grid gap-3 rounded-xl border border-[#EEF3FB] bg-[#F8FAFE] p-3.5 text-xs sm:grid-cols-3">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#075BCC]">
                        Links &amp; Contact
                      </p>
                      <p className="text-[#2C3B59]">{a.application_snapshot.personal?.phone || a.candidate_phone || "—"}</p>
                      {a.application_snapshot.personal?.linkedin_url && (
                        <a href={a.application_snapshot.personal.linkedin_url} target="_blank" rel="noreferrer" className="block font-semibold text-[#075BCC] hover:underline">LinkedIn ↗</a>
                      )}
                      {a.application_snapshot.personal?.github_url && (
                        <a href={a.application_snapshot.personal.github_url} target="_blank" rel="noreferrer" className="block font-semibold text-[#075BCC] hover:underline">GitHub ↗</a>
                      )}
                      {a.application_snapshot.personal?.portfolio_url && (
                        <a href={a.application_snapshot.personal.portfolio_url} target="_blank" rel="noreferrer" className="block font-semibold text-[#075BCC] hover:underline">Portfolio ↗</a>
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#075BCC]">
                        Education
                      </p>
                      <p className="font-semibold text-[#061A48]">{a.application_snapshot.education?.college_name || "—"}</p>
                      <p className="text-[#2C3B59]">
                        {[a.application_snapshot.education?.degree, a.application_snapshot.education?.branch].filter(Boolean).join(" · ") || "—"}
                      </p>
                      <p className="text-[#495A7A]">
                        {a.application_snapshot.education?.graduation_year ? `Batch ${a.application_snapshot.education.graduation_year}` : ""}
                        {a.application_snapshot.education?.cgpa ? ` · CGPA ${a.application_snapshot.education.cgpa}` : ""}
                        {a.application_snapshot.education?.backlogs ? ` · Backlogs: ${a.application_snapshot.education.backlogs}` : ""}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#075BCC]">
                        Experience &amp; Skills
                      </p>
                      <p className="font-semibold capitalize text-[#061A48]">
                        {a.application_snapshot.professional?.experience_level || "fresher"}
                        {a.application_snapshot.professional?.previous_company ? ` · ${a.application_snapshot.professional.previous_company}` : ""}
                      </p>
                      {a.application_snapshot.professional?.technical_skills && (
                        <p className="text-[#2C3B59]">{a.application_snapshot.professional.technical_skills}</p>
                      )}
                      {a.application_snapshot.professional?.projects && (
                        <p className="line-clamp-2 text-[#495A7A]">{a.application_snapshot.professional.projects}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Company Screening Question Answers */}
                {a.answers && a.answers.length > 0 && (
                  <div className="rounded-xl bg-[#F8FAFE] p-3.5 space-y-2 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[10px] text-[#5A6B8C]">
                      Candidate Answers
                    </p>
                    {a.answers.map((ans, idx) => (
                      <div key={idx}>
                        <p className="font-bold text-[#061A48]">{ans.question}</p>
                        <p className="text-[#2C3B59]">{ans.answer}</p>
                      </div>
                    ))}
                  </div>
                )}

                {replyTargetId === a.id && (
                  <div className="rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF]/60 p-4 space-y-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={replyStage}
                        onChange={(e) => setReplyStage(e.target.value)}
                        className="rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs font-bold text-[#061A48]"
                      >
                        {STAGES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                      <input
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        placeholder="Write reply message to candidate (emailed + shown in portal)..."
                        className="sm:col-span-2 rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void sendApplicantReply(a.id)}
                      className="mastry-ribbon-gradient rounded-xl px-4 py-2 text-xs font-bold text-white"
                    >
                      Send Email &amp; Update Candidate Portal
                    </button>
                  </div>
                )}

                {schedulingId === a.id && (
                  <div className="grid gap-2 border-t border-[#EEF3FB] pt-3 sm:grid-cols-4">
                    <input
                      value={interviewTitle}
                      onChange={(e) => setInterviewTitle(e.target.value)}
                      placeholder="Round title"
                      className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="datetime-local"
                      value={interviewAt}
                      onChange={(e) => setInterviewAt(e.target.value)}
                      className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs"
                    />
                    <input
                      value={interviewLink}
                      onChange={(e) => setInterviewLink(e.target.value)}
                      placeholder="Meeting link (Google Meet/Zoom)"
                      className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void scheduleInterview(a.id)}
                      className="mastry-ribbon-gradient rounded-xl px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Send Interview Invite
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <form onSubmit={submitVerification} className="space-y-4 rounded-2xl border border-[#E7E7F1] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1F6] pb-3.5">
            <div>
              <h2 className="text-base font-extrabold text-[#121224]">Company Verification Details</h2>
              <p className="text-xs text-[#717B9E]">Submit official registration details to verify your organization badge.</p>
            </div>
            <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
              dash?.organization.verification_status === "verified"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-800"
            }`}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {dash?.organization.verification_status || "Pending"}
            </span>
          </div>
          <input
            required
            minLength={3}
            value={regRef}
            onChange={(e) => setRegRef(e.target.value)}
            placeholder="CIN / GSTIN / Company Registration Number"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 text-sm"
          />
          <textarea
            required
            minLength={5}
            rows={3}
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Verification notes or official domain confirmation details"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-4 text-sm"
          />
          <button type="submit" className="rounded-full bg-[#275DF5] px-6 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4]">
            Submit Verification
          </button>
        </form>
      )}
        </div>
      </div>
    </div>
  );
}
