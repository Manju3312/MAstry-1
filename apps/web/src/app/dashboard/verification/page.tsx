"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, FileUp, ShieldCheck } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface VerificationStatusSummary {
  email_verified: boolean;
  student_verified: boolean;
  status: string;
  badges?: string[];
  review_notes?: string | null;
}

interface VerificationSubmission {
  id: string;
  verification_kind: string;
  verification_method: string;
  institution_id?: string | null;
  status: string;
  review_notes?: string | null;
  reviewed_at?: string | null;
  expires_at?: string | null;
  evidence_url?: string | null;
  created_at: string;
}

export default function StudentVerificationPage() {
  const [summary, setSummary] = useState<VerificationStatusSummary | null>(null);
  const [submissions, setSubmissions] = useState<VerificationSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [kind, setKind] = useState("student_status");
  const [method, setMethod] = useState("student_id_document");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const [statusData, listData] = await Promise.all([
        apiFetch<VerificationStatusSummary>("/api/v1/verification/profile/status"),
        apiFetch<VerificationSubmission[]>("/api/v1/verification/profile/me"),
      ]);
      setSummary(statusData);
      setSubmissions(listData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load verification status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("verification_kind", kind);
      form.append("verification_method", method);
      if (file) form.append("evidence", file);

      await apiFetch("/api/v1/verification/profile", {
        method: "POST",
        body: form,
      });
      setMessage("Verification evidence uploaded securely to private storage and queued for admin review.");
      setFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit profile verification.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Student & Identity Verification"
      subtitle="Submit enrollment or institutional evidence privately. Email verification and student verification are tracked independently."
    >
      {loading ? (
        <LoadingBlock label="Checking verification status..." />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--mastry-muted)]">
                    Account Email Status
                  </p>
                  <h2 className="mt-1 text-base font-extrabold">Email Verification</h2>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    Confirms ownership of your sign-in address. A verified email does not automatically mark you as a verified student.
                  </p>
                </div>
                <VerificationBadge status={summary?.email_verified ? "email_verified" : "not_verified"} />
              </div>
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--mastry-muted)]">
                    Campus & Enrolment Trust
                  </p>
                  <h2 className="mt-1 text-base font-extrabold">Student Profile Verification</h2>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    Granted only after the verification team approves uploaded ID, institution email, or registrar confirmation.
                  </p>
                </div>
                <VerificationBadge
                  status={
                    summary?.student_verified
                      ? "student_verified"
                      : summary?.status && summary.status !== "unverified"
                      ? summary.status
                      : "not_verified"
                  }
                />
              </div>
              {summary?.review_notes && (
                <div className="mt-3 rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3 text-xs">
                  <span className="font-bold">Reviewer Feedback:</span> {summary.review_notes}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <Card>
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#075BCC]" />
                <h2 className="text-base font-bold">Submit Supporting Verification Evidence</h2>
              </div>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                Uploaded files are stored in the private <code className="font-semibold">profile-verification-private</code> bucket and accessed only via short-lived signed URLs by authorized reviewers.
              </p>

              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Verification Type</label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2.5 text-sm"
                  >
                    <option value="student_status">Student Status Verification</option>
                    <option value="identity">Identity Verification (Approved Review)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">Verification Method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2.5 text-sm"
                  >
                    <option value="student_id_document">Student ID / Enrolment Document</option>
                    <option value="institution_email">Institution Email Confirmation</option>
                    <option value="institution_confirmation">Institution / Placement Cell Confirmation</option>
                    <option value="manual_review">Manual Verification Review</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">Evidence Document (PDF, PNG, JPG, WEBP)</label>
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-4 py-3 text-xs hover:border-[#075BCC]">
                    <span className="flex items-center gap-2 font-medium text-[var(--mastry-text)]">
                      <FileUp size={16} className="text-[#075BCC]" />
                      {file ? file.name : "Choose Student ID, Bonafide Certificate, or Official Transcript"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>

                {error && <p className="rounded-xl bg-[#D34E5B]/10 p-3 text-xs font-semibold text-[#D34E5B]">{error}</p>}
                {message && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-[#138A62]/10 p-3 text-xs font-semibold text-[#138A62]">
                    <CheckCircle2 size={14} /> {message}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#071B4B] disabled:opacity-60"
                  >
                    {submitting ? "Uploading securely..." : "Submit for Verification"}
                  </button>
                  <Link href="/dashboard/profile/edit" className="text-xs font-semibold text-[#075BCC] hover:underline">
                    Update college & degree details
                  </Link>
                </div>
              </form>
            </Card>

            <Card>
              <h2 className="text-base font-bold">Submission History</h2>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                Track every verification request, reviewer decision, and feedback.
              </p>

              <div className="mt-4 space-y-3">
                {submissions.length === 0 ? (
                  <EmptyState
                    title="No submissions yet"
                    description="Upload your college ID or institutional proof to earn the Student Verified badge."
                  />
                ) : (
                  submissions.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold capitalize">
                          {item.verification_kind.replace(/_/g, " ")} · {item.verification_method.replace(/_/g, " ")}
                        </span>
                        <VerificationBadge
                          status={item.status === "verified" ? "student_verified" : item.status}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--mastry-muted)]">
                        Submitted {new Date(item.created_at).toLocaleString()}
                        {item.reviewed_at ? ` · Reviewed ${new Date(item.reviewed_at).toLocaleString()}` : ""}
                      </p>
                      {item.review_notes && (
                        <p className="mt-2 rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[11px]">
                          <strong>Feedback:</strong> {item.review_notes}
                        </p>
                      )}
                      {item.evidence_url && (
                        <a
                          href={item.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 font-semibold text-[#075BCC] hover:underline"
                        >
                          View Private Evidence <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
