"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function CreateRecruiterJobPage() {
  const router = useRouter();
  const [verificationStatus, setVerificationStatus] = useState<string>("verified");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [responsibilities, setResponsibilities] = useState("");
  const [educationCriteria, setEducationCriteria] = useState("B.Tech / M.Tech / MCA");
  const [requiredSkills, setRequiredSkills] = useState("Python, FastAPI, PostgreSQL");
  const [preferredSkills, setPreferredSkills] = useState("LangGraph, Docker-free CI");
  const [employmentType, setEmploymentType] = useState("internship");
  const [workMode, setWorkMode] = useState("hybrid");
  const [city, setCity] = useState("Hyderabad");
  const [salaryMin, setSalaryMin] = useState("25000");
  const [salaryMax, setSalaryMax] = useState("45000");
  const [graduationYears, setGraduationYears] = useState("2026, 2027");
  const [minCgpa, setMinCgpa] = useState("7.0");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ verification_status: string }>("/recruiter/company")
      .then((c) => setVerificationStatus(c.verification_status))
      .catch(() => undefined);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const created = await apiFetch<{ id: string }>("/recruiter/jobs", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          responsibilities,
          education_criteria: educationCriteria,
          required_skills: requiredSkills.split(",").map((s) => s.trim()).filter(Boolean),
          preferred_skills: preferredSkills.split(",").map((s) => s.trim()).filter(Boolean),
          employment_type: employmentType,
          work_mode: workMode,
          city,
          salary_min: Number(salaryMin) || null,
          salary_max: Number(salaryMax) || null,
          graduation_years: graduationYears.split(",").map((y) => Number(y.trim())).filter(Boolean),
          eligibility_rules: { min_cgpa: Number(minCgpa) || 6.0 },
          submit_for_review: true,
        }),
      });
      router.push(`/recruiter/jobs/${created.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to create job.");
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title="Post a New Job"
      subtitle="New jobs enter admin moderation queue before going live in the verified marketplace."
    >
      <Card className="max-w-3xl">
        {verificationStatus !== "verified" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C47A13]/40 bg-[#C47A13]/10 p-3 text-xs text-[#C47A13]">
            <span>
              Your organization is currently <b>{verificationStatus}</b>. Complete company verification before posting jobs.
            </span>
            <Link href="/recruiter/company/verification" className="rounded-lg bg-[#075BCC] px-3 py-1.5 font-semibold text-white">
              Verify Company →
            </Link>
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
            {error}
          </div>
        )}
        <form onSubmit={(e) => void submit(e)} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Position Title</label>
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AI Engineer Intern"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Employment Type</label>
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            >
              <option value="internship">Internship</option>
              <option value="full_time">Full-time</option>
              <option value="fresher">Fresher</option>
              <option value="part_time">Part-time</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Work Mode</label>
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            >
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="remote">Remote</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Education Criteria</label>
            <input
              value={educationCriteria}
              onChange={(e) => setEducationCriteria(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Salary / Stipend Min (INR)</label>
            <input
              type="number"
              value={salaryMin}
              onChange={(e) => setSalaryMin(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Salary / Stipend Max (INR)</label>
            <input
              type="number"
              value={salaryMax}
              onChange={(e) => setSalaryMax(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Required Skills (comma-separated)</label>
            <input
              value={requiredSkills}
              onChange={(e) => setRequiredSkills(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Preferred Skills (comma-separated)</label>
            <input
              value={preferredSkills}
              onChange={(e) => setPreferredSkills(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Eligible Graduation Years</label>
            <input
              value={graduationYears}
              onChange={(e) => setGraduationYears(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Minimum CGPA</label>
            <input
              value={minCgpa}
              onChange={(e) => setMinCgpa(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Job Description</label>
            <textarea
              required
              minLength={20}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the team, role expectations, and tech stack..."
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Key Responsibilities</label>
            <textarea
              rows={3}
              value={responsibilities}
              onChange={(e) => setResponsibilities(e.target.value)}
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              disabled={submitting}
              type="submit"
              className="rounded-xl bg-[#075BCC] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B] disabled:opacity-50"
            >
              {submitting ? "Submitting Job..." : "Submit Job for Verification"}
            </button>
          </div>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
