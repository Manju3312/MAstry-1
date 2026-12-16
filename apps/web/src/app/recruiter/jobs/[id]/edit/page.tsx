"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RecruiterJobEdit {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  education_criteria: string | null;
  employment_type: string;
  work_mode: string;
  city: string | null;
  salary_min: number | null;
  salary_max: number | null;
  required_skills: string[];
  preferred_skills: string[];
}

export default function EditRecruiterJobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [responsibilities, setResponsibilities] = useState("");
  const [city, setCity] = useState("");
  const [workMode, setWorkMode] = useState("hybrid");
  const [requiredSkills, setRequiredSkills] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    apiFetch<RecruiterJobEdit>(`/recruiter/jobs/${id}`)
      .then((j) => {
        setTitle(j.title);
        setDescription(j.description);
        setResponsibilities(j.responsibilities || "");
        setCity(j.city || "");
        setWorkMode(j.work_mode);
        setRequiredSkills(j.required_skills.join(", "));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load job."))
      .finally(() => setLoading(false));
  }, [id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/recruiter/jobs/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          title,
          description,
          responsibilities,
          city,
          work_mode: workMode,
          required_skills: requiredSkills.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      router.push(`/recruiter/jobs/${id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to update job.");
      setSaving(false);
    }
  }

  return (
    <WorkspaceShell area="recruiter" title="Edit Job Requisition" subtitle="Update role specifications and required skills.">
      <div className="mb-4">
        <Link href={`/recruiter/jobs/${id}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Job Details
        </Link>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingBlock label="Loading job editor..." />
      ) : (
        <Card className="max-w-3xl">
          <form onSubmit={(e) => void save(e)} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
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
              <label className="mb-1 block text-xs font-semibold">Description</label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Responsibilities</label>
              <textarea
                rows={3}
                value={responsibilities}
                onChange={(e) => setResponsibilities(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <button
              disabled={saving}
              type="submit"
              className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </Card>
      )}
    </WorkspaceShell>
  );
}
