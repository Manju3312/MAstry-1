"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, FileUp, ShieldCheck } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, StatusBadge, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface JobVerificationItem {
  id: string;
  verification_method?: string | null;
  verification_notes?: string | null;
  status: string;
  review_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface JobDetail {
  id: string;
  title: string;
  status: string;
  verification_status: string;
  city?: string | null;
  work_mode: string;
  verifications?: JobVerificationItem[];
}

export default function RecruiterJobVerificationPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState("manual_review");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadJob() {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiFetch<JobDetail>(`/api/v1/recruiter/jobs/${id}`);
      setJob(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load job verification state.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadJob();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSubmitting(true);
    setMsg("");
    setErr("");
    try {
      const form = new FormData();
      form.append("verification_method", method);
      form.append("note", note);
      if (file) form.append("evidence", file);

      await apiFetch(`/api/v1/recruiter/jobs/${id}/submit-verification`, {
        method: "POST",
        body: form,
      });
      setMsg("Job submitted for Super Admin verification review.");
      setNote("");
      setFile(null);
      await loadJob();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  const badgeKey =
    job?.verification_status === "verified"
      ? "verified_job"
      : job?.verification_status === "pending"
      ? "pending_review"
      : job?.verification_status || "pending_review";

  return (
    <WorkspaceShell
      area="recruiter"
      title={job ? `Job Verification · ${job.title}` : "Job Verification"}
      subtitle="Only administrator-approved jobs receive the Verified Job badge and publish to students."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/recruiter/jobs/${id}`} className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Job Details
        </Link>
        {job && (
          <Link
            href={`/recruiter/jobs/${job.id}/edit`}
            className="rounded-xl border border-[var(--mastry-border)] px-3.5 py-1.5 text-xs font-semibold hover:border-[#075BCC]"
          >
            Edit Listing
          </Link>
        )}
      </div>

      {loading ? (
        <LoadingBlock label="Loading job verification workflow..." />
      ) : !job ? (
        <Card>
          <p className="text-sm text-[#D34E5B]">{err || "Job not found."}</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#075BCC]" />
                <h2 className="text-base font-bold">Submit / Re-submit for Job Verification</h2>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={job.status} />
                <VerificationBadge status={badgeKey} />
              </div>
            </div>

            <p className="mt-2 text-xs text-[var(--mastry-muted)]">
              Remember: a Verified Company does not automatically make individual job postings verified. Each requisition is checked for authenticity, accurate salary/eligibility criteria, and safe application channels.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Verification Method</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm"
                >
                  <option value="manual_review">Standard Moderator Audit</option>
                  <option value="domain_match">Company Domain / Official Requisition Match</option>
                  <option value="ats_sync">Authorized ATS Requisition Sync</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Reviewer Notes / Authorization Details</label>
                <textarea
                  required
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Provide requisition ID, hiring manager contact, or explain changes made after review feedback..."
                  className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Supporting Requisition Proof (Optional PDF/Image)</label>
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-4 py-3 text-xs hover:border-[#075BCC]">
                  <span className="flex items-center gap-2 font-medium">
                    <FileUp size={15} className="text-[#075BCC]" />
                    {file ? file.name : "Upload private proof to job-verification-private"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              {err && <p className="rounded-xl bg-[#D34E5B]/10 p-3 text-xs font-semibold text-[#D34E5B]">{err}</p>}
              {msg && (
                <p className="flex items-center gap-1.5 rounded-xl bg-[#138A62]/10 p-3 text-xs font-semibold text-[#138A62]">
                  <CheckCircle2 size={14} /> {msg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#071B4B] disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit Job for Approval"}
              </button>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-bold">Verification Audit Trail</h2>
            <div className="mt-4 space-y-3">
              {!job.verifications || job.verifications.length === 0 ? (
                <EmptyState
                  title="No verification reviews recorded"
                  description="Submit this requisition using the form to start administrator review."
                />
              ) : (
                job.verifications.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold capitalize">{(v.verification_method || "manual_review").replace(/_/g, " ")}</span>
                      <VerificationBadge
                        status={
                          v.status === "verified"
                            ? "verified_job"
                            : v.status === "pending"
                            ? "pending_review"
                            : v.status
                        }
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--mastry-muted)]">
                      Submitted {new Date(v.created_at).toLocaleString()}
                      {v.reviewed_at ? ` · Reviewed ${new Date(v.reviewed_at).toLocaleString()}` : ""}
                    </p>
                    {v.verification_notes && <p className="mt-2">{v.verification_notes}</p>}
                    {v.review_note && (
                      <p className="mt-2 rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[11px]">
                        <strong>Admin Feedback:</strong> {v.review_note}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
