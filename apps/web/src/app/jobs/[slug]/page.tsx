"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, CheckCircle2, MapPin, Rocket, Sparkles } from "lucide-react";
import { apiFetch, type JobItem } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import { JobApplicationForm } from "@/components/JobApplicationForm";

export default function JobDetailPage() {
  const params = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [job, setJob] = useState<JobItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [autoApplying, setAutoApplying] = useState(false);
  const [appliedMsg, setAppliedMsg] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await apiFetch<JobItem>(`/jobs/${params.slug}`, { skipAuth: true });
        if (active) setJob(data);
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
  }, [params.slug]);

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
                href={`/ai?agent=resume-optimizer&jobId=${encodeURIComponent(job.id)}&prompt=${encodeURIComponent(`Check my resume ATS score and design a tailored resume for "${job.title}" at ${job.company_name}.`)}`}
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
              <JobApplicationForm
                jobId={job.id}
                companyName={job.company_name}
                onSubmitted={(msg) => setAppliedMsg(msg)}
              />
            )}
            {error && !appliedMsg && (
              <p className="text-xs font-semibold text-red-600">{error}</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
