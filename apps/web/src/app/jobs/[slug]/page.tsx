"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, CheckCircle2, MapPin, Rocket, Sparkles } from "lucide-react";
import { apiFetch, type JobItem, type ResumeItem } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";

export default function JobDetailPage() {
  const params = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [job, setJob] = useState<JobItem | null>(null);
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(true);
  const [coverNote, setCoverNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [autoApplying, setAutoApplying] = useState(false);
  const [appliedMsg, setAppliedMsg] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await apiFetch<JobItem>(`/jobs/${params.slug}`, { skipAuth: true });
        if (active) setJob(data);
        if (user) {
          const resList = await apiFetch<ResumeItem[]>("/resumes").catch(() => []);
          if (active && resList.length > 0) {
            setResumes(resList);
            const def = resList.find((r) => r.is_default) || resList[0];
            setSelectedResumeId(def.id);
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Job not found.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (params.slug) void load();
    return () => {
      active = false;
    };
  }, [params.slug, user]);

  async function applyNow(e: React.FormEvent) {
    e.preventDefault();
    if (!job) return;
    setSubmitting(true);
    setError("");
    setAppliedMsg("");
    try {
      const allAnswers: Record<string, string> = {};
      for (const q of job.screening_questions || []) {
        const ans = (answersMap[q] || "").trim();
        if (!ans) {
          setError(`Please answer the company question: "${q}"`);
          setSubmitting(false);
          return;
        }
        allAnswers[q] = ans;
      }
      if (coverNote.trim()) {
        allAnswers["Candidate Note"] = coverNote.trim();
      }
      await apiFetch(`/applications/jobs/${job.id}/apply`, {
        method: "POST",
        body: JSON.stringify({
          resume_id: selectedResumeId || null,
          consented: consent,
          answers: allAnswers,
        }),
      });
      setAppliedMsg("Application submitted! Track status and recruiter replies in Student Hub.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit application.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAiAutoApply() {
    if (!job) return;
    setAutoApplying(true);
    setError("");
    setAppliedMsg("");
    try {
      const res = await apiFetch<{ ats_score: number }>("/agent/auto-apply", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          resume_id: selectedResumeId || null,
          consented: true,
        }),
      });
      setAppliedMsg(
        `AI tailored your resume (ATS ${res.ats_score}/100), answered company questions, and applied! Check Student Hub.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI auto-apply failed.");
    } finally {
      setAutoApplying(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl border border-[#DCE6F5] bg-white" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 text-center">
          <p className="text-base font-bold text-[#061A48]">{error || "Job not found"}</p>
          <Link href="/jobs" className="mt-4 inline-block text-sm font-bold text-[#075BCC]">
            ← Back to Verified Jobs
          </Link>
        </div>
      </div>
    );
  }

  const minCgpa = job.eligibility_rules?.min_cgpa as number | string | undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/jobs" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#075BCC]">
        <ArrowLeft className="h-3.5 w-3.5" /> All Verified Jobs
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-xs lg:col-span-7 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#5A6B8C]">
              <span>{job.company_name}</span>
              {job.company_verified && <BadgeCheck className="h-4 w-4 text-[#079BEA]" />}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-[#061A48] sm:text-3xl">{job.title}</h1>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-[#495A7A]">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFE] px-2.5 py-1">
                <MapPin className="h-3.5 w-3.5 text-[#079BEA]" />
                {job.city || job.country} · {job.work_mode}
              </span>
              <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 uppercase text-[#075BCC]">
                {job.employment_type.replace("_", " ")}
              </span>
              {(job.salary_min || job.salary_max) && (
                <span className="rounded-lg bg-[#F8FAFE] px-2.5 py-1 font-mono">
                  {job.currency} {job.salary_min ?? "—"} – {job.salary_max ?? "—"}
                </span>
              )}
              {typeof job.experience_min_months === "number" && (
                <span className="rounded-lg bg-[#F8FAFE] px-2.5 py-1">
                  Exp: {job.experience_min_months}+ months
                </span>
              )}
            </div>
          </div>

          <div className="space-y-5 text-sm leading-relaxed text-[#2C3B59]">
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                Role Overview
              </h2>
              <p className="mt-2 whitespace-pre-line">{job.description}</p>
            </div>
            {job.responsibilities && (
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                  Responsibilities
                </h2>
                <p className="mt-2 whitespace-pre-line">{job.responsibilities}</p>
              </div>
            )}
            {(job.education_criteria || minCgpa || (job.graduation_years && job.graduation_years.length > 0)) && (
              <div className="rounded-2xl bg-[#F8FAFE] p-4 text-xs space-y-1">
                <h2 className="font-extrabold uppercase tracking-wider text-[#061A48]">
                  Eligibility Criteria
                </h2>
                {job.education_criteria && <p className="text-[#2C3B59]">{job.education_criteria}</p>}
                {minCgpa && <p className="font-semibold text-[#075BCC]">Minimum CGPA: {minCgpa}</p>}
                {job.graduation_years && job.graduation_years.length > 0 && (
                  <p className="font-semibold text-[#061A48]">
                    Eligible Batches: {job.graduation_years.join(", ")}
                  </p>
                )}
              </div>
            )}
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                Required &amp; Preferred Skills
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {job.required_skills.map((s) => (
                  <span key={s} className="rounded-xl bg-[#EFF7FF] px-3 py-1 text-xs font-bold text-[#075BCC]">
                    {s}
                  </span>
                ))}
                {job.preferred_skills.map((s) => (
                  <span key={s} className="rounded-xl border border-[#DCE6F5] bg-white px-3 py-1 text-xs font-semibold text-[#495A7A]">
                    {s} (Preferred)
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#061A48]">Apply to {job.company_name}</h2>
              <p className="mt-1 text-xs text-[#5A6B8C]">
                Design a company-tailored resume in MAstry AI for the best ATS score, or apply directly below.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Link
                href={`/ai?jobId=${encodeURIComponent(job.id)}&prompt=${encodeURIComponent(`Check my resume ATS score and design a tailored resume for "${job.title}" at ${job.company_name}.`)}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] px-3 py-2.5 text-xs font-bold text-[#075BCC] hover:bg-[#DCEBFF]"
              >
                <Sparkles className="h-4 w-4" />
                Tailor in MAstry AI
              </Link>
              {user && (
                <button
                  type="button"
                  disabled={autoApplying}
                  onClick={() => void handleAiAutoApply()}
                  className="mastry-ribbon-gradient flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Rocket className="h-4 w-4" />
                  {autoApplying ? "Auto-Applying..." : "AI Auto-Apply"}
                </button>
              )}
            </div>

            {appliedMsg ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 space-y-2">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{appliedMsg}</span>
                </div>
                <Link href="/dashboard" className="inline-block font-bold text-[#075BCC] underline">
                  Open Student Hub Applications →
                </Link>
              </div>
            ) : !user ? (
              <Link
                href={`/login?next=/jobs/${job.slug || job.id}`}
                className="block w-full rounded-xl bg-[#061A48] py-3 text-center text-xs font-bold text-white hover:bg-[#075BCC]"
              >
                Sign in as Student to Apply
              </Link>
            ) : (
              <form onSubmit={applyNow} className="space-y-3.5 border-t border-[#EEF3FB] pt-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#495A7A]">
                    Select Resume
                  </label>
                  {resumes.length > 0 ? (
                    <select
                      value={selectedResumeId}
                      onChange={(e) => setSelectedResumeId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
                    >
                      {resumes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.file_name}){r.is_default ? " — Default" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="mt-1 text-xs text-amber-700">
                      No uploaded resume found—upload one in{" "}
                      <Link href="/dashboard" className="font-bold underline">Student Hub</Link> or use AI Auto-Apply above.
                    </p>
                  )}
                </div>

                {(job.screening_questions || []).map((question) => (
                  <div key={question}>
                    <label className="block text-xs font-bold text-[#061A48]">
                      {question} <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={answersMap[question] || ""}
                      onChange={(e) =>
                        setAnswersMap((prev) => ({ ...prev, [question]: e.target.value }))
                      }
                      placeholder="Your answer for the recruiter..."
                      className="mt-1 w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs text-[#061A48] outline-none focus:border-[#075BCC]"
                    />
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-bold text-[#495A7A]">
                    Additional Note for Recruiter (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder="Highlight relevant projects, availability, or links..."
                    className="mt-1 w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs text-[#061A48] outline-none focus:border-[#075BCC]"
                  />
                </div>

                <label className="flex items-start gap-2 text-[11px] text-[#5A6B8C]">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  I consent to share my profile, mobile contact, answers, and resume with {job.company_name}.
                </label>

                {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting || !consent}
                  className="w-full rounded-xl bg-[#061A48] py-3 text-xs font-bold text-white hover:bg-[#075BCC] disabled:opacity-50"
                >
                  {submitting ? "Submitting Application..." : "Submit Application to Recruiter"}
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
