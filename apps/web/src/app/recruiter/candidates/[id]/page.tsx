"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ApplicantDetail {
  id: string;
  status: string;
  job: { id: string; title: string } | null;
  candidate: {
    id: string;
    full_name: string;
    email: string;
    headline: string | null;
    college_name: string | null;
    degree: string | null;
    branch: string | null;
    graduation_year: number | null;
    cgpa: number | null;
    skills: string[];
    experiences: Array<{ company_name: string; title: string; description: string | null }>;
    projects: Array<{ title: string; description: string | null; tech_stack: string[] }>;
  };
  resume_version: { id: string; title: string; ats_score: number; content_markdown: string } | null;
  answers: Array<{ question: string; answer: string }>;
  notes: Array<{ id: string; note: string; created_at: string }>;
  interviews: Array<{ id: string; title: string; scheduled_at: string; meeting_link: string | null; status: string }>;
}

export default function RecruiterCandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<ApplicantDetail | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [ivTitle, setIvTitle] = useState("Technical Round 1");
  const [ivTime, setIvTime] = useState("");
  const [ivLink, setIvLink] = useState("https://meet.mastry.in/interview-room");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<ApplicantDetail>(`/recruiter/applicants/${id}`);
      setDetail(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load candidate dossier.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) void load();
  }, [id]);

  async function changeStage(stage: string) {
    setFeedback("");
    await apiFetch(`/recruiter/applications/${id}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ status: stage }),
    });
    setFeedback(`Moved candidate to ${stage}.`);
    await load();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    await apiFetch(`/recruiter/applications/${id}/notes?note=${encodeURIComponent(noteDraft.trim())}`, {
      method: "POST",
    });
    setNoteDraft("");
    await load();
  }

  async function scheduleInterview(e: React.FormEvent) {
    e.preventDefault();
    const iso = ivTime ? new Date(ivTime).toISOString() : new Date(Date.now() + 86400000).toISOString();
    await apiFetch(
      `/recruiter/applications/${id}/interviews?title=${encodeURIComponent(ivTitle)}&scheduled_at=${encodeURIComponent(iso)}&meeting_link=${encodeURIComponent(ivLink)}`,
      { method: "POST" }
    );
    setFeedback("Interview scheduled and candidate notified.");
    await load();
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title={detail ? detail.candidate.full_name : "Candidate Dossier"}
      subtitle={detail?.job ? `Applicant for ${detail.job.title}` : undefined}
    >
      <div className="mb-4">
        <Link href="/recruiter/applicants" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Applicants
        </Link>
      </div>

      {feedback && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-sm text-[#138A62]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading candidate evaluation..." />
      ) : !detail ? null : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">{detail.candidate.full_name}</h2>
                  <p className="text-sm text-[var(--mastry-muted)]">
                    {detail.candidate.email} • {detail.candidate.college_name || "University"} ({detail.candidate.graduation_year || "Grad"})
                  </p>
                </div>
                <StatusBadge status={detail.status} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {detail.candidate.skills.map((s) => (
                  <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">
                    {s}
                  </span>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--mastry-border)] pt-4">
                {["under_review", "shortlisted", "assessment", "interview", "selected", "rejected"].map((st) => (
                  <button
                    key={st}
                    onClick={() => void changeStage(st)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${
                      detail.status === st
                        ? "bg-[#075BCC] text-white"
                        : "border border-[var(--mastry-border)] hover:border-[#075BCC]"
                    }`}
                  >
                    {st.replaceAll("_", " ")}
                  </button>
                ))}
              </div>
            </Card>

            {detail.resume_version && (
              <Card>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold">{detail.resume_version.title}</h3>
                  <span className="rounded-full bg-[#138A62]/12 px-3 py-0.5 text-xs font-bold text-[#138A62]">
                    ATS Score: {detail.resume_version.ats_score}%
                  </span>
                </div>
                <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[var(--mastry-bg)] p-4 text-xs">
                  {detail.resume_version.content_markdown}
                </pre>
              </Card>
            )}

            {detail.answers.length > 0 && (
              <Card className="space-y-3">
                <h3 className="text-base font-bold">Application Screening Answers</h3>
                {detail.answers.map((ans, idx) => (
                  <div key={idx} className="rounded-xl bg-[var(--mastry-bg)] p-3">
                    <p className="text-xs font-bold">{ans.question}</p>
                    <p className="mt-1 text-sm">{ans.answer}</p>
                  </div>
                ))}
              </Card>
            )}
          </div>

          <div className="space-y-5">
            <Card>
              <h3 className="text-base font-bold">Schedule Interview</h3>
              <form onSubmit={(e) => void scheduleInterview(e)} className="mt-3 space-y-3">
                <input
                  required
                  value={ivTitle}
                  onChange={(e) => setIvTitle(e.target.value)}
                  placeholder="Round name"
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <input
                  type="datetime-local"
                  value={ivTime}
                  onChange={(e) => setIvTime(e.target.value)}
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <input
                  value={ivLink}
                  onChange={(e) => setIvLink(e.target.value)}
                  placeholder="Meeting URL"
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white">
                  Send Interview Invite
                </button>
              </form>
              {detail.interviews.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-[var(--mastry-border)] pt-3 text-xs">
                  {detail.interviews.map((iv) => (
                    <div key={iv.id} className="rounded-lg bg-[var(--mastry-bg)] p-2.5">
                      <p className="font-bold">{iv.title}</p>
                      <p className="text-[var(--mastry-muted)]">{new Date(iv.scheduled_at).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h3 className="text-base font-bold">Recruiter Evaluation Notes</h3>
              <form onSubmit={(e) => void addNote(e)} className="mt-3 space-y-2">
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Private hiring-team evaluation note..."
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-xl border border-[#075BCC] py-2 text-xs font-semibold text-[#075BCC]">
                  Save Note
                </button>
              </form>
              <div className="mt-3 space-y-2">
                {detail.notes.map((n) => (
                  <div key={n.id} className="rounded-lg bg-[var(--mastry-bg)] p-2.5 text-xs">
                    <p>{n.note}</p>
                    <p className="mt-1 text-[var(--mastry-muted)]">{new Date(n.created_at).toLocaleDateString()}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
