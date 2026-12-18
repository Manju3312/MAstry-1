"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, RotateCcw, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { AlertBanner, Card, EmptyState, FilterTabs, LoadingBlock, StatusBadge, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface JobVerificationRow {
  id: string;
  job_id: string;
  job_title: string;
  job_status: string;
  job_verification_status: string;
  company_name: string;
  organization_verification_status: string;
  city?: string | null;
  work_mode: string;
  verification_method?: string | null;
  status: string;
  note?: string | null;
  evidence_url?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
}

const JOB_TABS = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "changes_requested", label: "Changes Requested" },
  { value: "rejected", label: "Rejected" },
  { value: "revoked", label: "Revoked" },
  { value: "", label: "All Job Reviews" },
];

export default function AdminJobsPage() {
  const [rows, setRows] = useState<JobVerificationRow[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function refresh(targetFilter = filter) {
    setLoading(true);
    try {
      const data = await apiFetch<JobVerificationRow[]>(
        `/api/v1/admin/job-verifications${targetFilter ? `?status=${encodeURIComponent(targetFilter)}` : ""}`
      );
      setRows(data);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    apiFetch<JobVerificationRow[]>(
      `/api/v1/admin/job-verifications${filter ? `?status=${encodeURIComponent(filter)}` : ""}`
    )
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch(() => {
        if (alive) setRows([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filter]);

  return (
    <WorkspaceShell
      area="admin"
      title="Job Verification & Fraud Defense"
      subtitle="Verify employer status, requisition authenticity, and deadlines before publishing any job to students."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          tabs={JOB_TABS}
          value={filter}
          onChange={(next) => {
            setLoading(true);
            setFilter(next);
          }}
        />
        {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
      </div>

      {loading ? (
        <LoadingBlock label="Loading job verification queue..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No job verification records here"
          description="Submitted recruiter jobs waiting for moderation or previously reviewed jobs appear here."
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((j) => (
            <Card key={j.id} className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold">{j.job_title}</h3>
                  <StatusBadge status={j.job_status} />
                  <VerificationBadge
                    status={
                      j.status === "verified"
                        ? "verified_job"
                        : j.status === "pending"
                        ? "pending_review"
                        : j.status
                    }
                  />
                  <VerificationBadge
                    status={
                      j.organization_verification_status === "verified"
                        ? "verified_company"
                        : "pending_verification"
                    }
                    label={
                      j.organization_verification_status === "verified"
                        ? "Company Verified"
                        : "Company Unverified"
                    }
                  />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {j.company_name} · {j.city || "India"} · {j.work_mode} · Method:{" "}
                  <span className="capitalize">{(j.verification_method || "manual_review").replace(/_/g, " ")}</span>
                </p>
                <p className="text-[11px] text-[var(--mastry-muted)]">
                  {j.submitted_at ? `Submitted ${new Date(j.submitted_at).toLocaleString()}` : ""}
                  {j.reviewed_at ? ` · Reviewed ${new Date(j.reviewed_at).toLocaleString()}` : ""}
                </p>
                {j.evidence_url && (
                  <a
                    href={j.evidence_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#075BCC] hover:underline"
                  >
                    Inspect Requisition Proof <ExternalLink size={12} />
                  </a>
                )}
                {j.note && (
                  <p className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-2 text-xs">
                    <strong>Notes:</strong> {j.note}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                {j.status !== "verified" && (
                  <button
                    type="button"
                    disabled={j.organization_verification_status !== "verified"}
                    title={
                      j.organization_verification_status !== "verified"
                        ? "Verify parent company before approving job"
                        : undefined
                    }
                    onClick={() =>
                      setModal({
                        title: `Approve & Publish "${j.job_title}"?`,
                        description: `Grants Verified Job badge and makes the posting visible to students under ${j.company_name}.`,
                        actionLabel: "Approve & Publish",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/job-verifications/${j.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note }),
                          });
                          setNotice(`Approved & published "${j.job_title}".`);
                          await refresh();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-45"
                  >
                    <Check size={14} /> Approve & Publish
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      title: `Request changes on "${j.job_title}"?`,
                      description: "Moves job back to draft so recruiter can fix details and resubmit.",
                      actionLabel: "Request Changes",
                      tone: "warn",
                      requireNote: true,
                      onConfirm: async (note) => {
                        await apiFetch(`/api/v1/admin/job-verifications/${j.id}/reject`, {
                          method: "POST",
                          body: JSON.stringify({ decision: "changes_requested", note }),
                        });
                        setNotice(`Requested changes on "${j.job_title}".`);
                        await refresh();
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#C47A13]/40 px-3.5 py-2 text-xs font-bold text-[#C47A13]"
                >
                  <RotateCcw size={13} /> Request Changes
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      title:
                        j.status === "verified"
                          ? `Revoke Verified status on "${j.job_title}"?`
                          : `Reject "${j.job_title}"?`,
                      description: "Unpublishes the listing and logs an audit entry with your reason.",
                      actionLabel: j.status === "verified" ? "Confirm Revoke" : "Confirm Reject",
                      tone: "reject",
                      requireNote: true,
                      onConfirm: async (note) => {
                        await apiFetch(`/api/v1/admin/job-verifications/${j.id}/reject`, {
                          method: "POST",
                          body: JSON.stringify({
                            decision: j.status === "verified" ? "revoked" : "rejected",
                            note,
                          }),
                        });
                        setNotice(`Updated job verification status for "${j.job_title}".`);
                        await refresh();
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B]/40 px-3.5 py-2 text-xs font-bold text-[#D34E5B]"
                >
                  <X size={14} /> {j.status === "verified" ? "Revoke" : "Reject"}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ReviewActionModal action={modal} onClose={() => setModal(null)} />
    </WorkspaceShell>
  );
}
