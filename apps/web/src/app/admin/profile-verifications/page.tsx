"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, RotateCcw, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { AlertBanner, Card, EmptyState, FilterTabs, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface ProfileVerificationRow {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  email_verified: boolean;
  verification_kind: string;
  verification_method: string;
  status: string;
  review_notes?: string | null;
  reviewed_at?: string | null;
  expires_at?: string | null;
  evidence_url?: string | null;
  created_at: string;
}

const PROFILE_TABS = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "needs_resubmission", label: "Needs Resubmission" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
  { value: "", label: "All Submissions" },
];

export default function AdminProfileVerificationsPage() {
  const [rows, setRows] = useState<ProfileVerificationRow[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function refresh(targetFilter = filter) {
    setLoading(true);
    try {
      const data = await apiFetch<ProfileVerificationRow[]>(
        `/api/v1/admin/profile-verifications${targetFilter ? `?status=${encodeURIComponent(targetFilter)}` : ""}`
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
    apiFetch<ProfileVerificationRow[]>(
      `/api/v1/admin/profile-verifications${filter ? `?status=${encodeURIComponent(filter)}` : ""}`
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
      title="Student & Identity Verifications"
      subtitle="Inspect private student enrollment documents via signed URLs and issue Student Verified / Identity Verified badges."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          tabs={PROFILE_TABS}
          value={filter}
          onChange={(next) => {
            setLoading(true);
            setFilter(next);
          }}
        />
        {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
      </div>

      {loading ? (
        <LoadingBlock label="Loading student verification submissions..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No profile verification submissions here"
          description="Student enrollment and identity proof uploads appear in this queue."
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold">{r.user_name}</h3>
                  <VerificationBadge status={r.email_verified ? "email_verified" : "not_verified"} />
                  <VerificationBadge
                    status={
                      r.status === "verified"
                        ? r.verification_kind === "identity"
                          ? "identity_verified"
                          : "student_verified"
                        : r.status
                    }
                  />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {r.user_email} · Type:{" "}
                  <strong className="capitalize text-[var(--mastry-text)]">
                    {r.verification_kind.replace(/_/g, " ")}
                  </strong>{" "}
                  · Method: <span className="capitalize">{r.verification_method.replace(/_/g, " ")}</span>
                </p>
                <p className="text-[11px] text-[var(--mastry-muted)]">
                  Submitted {new Date(r.created_at).toLocaleString()}
                  {r.reviewed_at ? ` · Reviewed ${new Date(r.reviewed_at).toLocaleString()}` : ""}
                </p>
                {r.evidence_url && (
                  <a
                    href={r.evidence_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#075BCC] hover:underline"
                  >
                    Open Signed Private Evidence (5 min) <ExternalLink size={12} />
                  </a>
                )}
                {r.review_notes && (
                  <p className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-2 text-xs">
                    <strong>Review Notes:</strong> {r.review_notes}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                {r.status !== "verified" && (
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Approve ${r.verification_kind.replace(/_/g, " ")} verification?`,
                        description: `Grants verified status to ${r.user_email} with an audit record and 1-year validity.`,
                        actionLabel: "Confirm Verification",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/profile-verifications/${r.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note }),
                          });
                          setNotice(`Verified ${r.user_email}.`);
                          await refresh();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Check size={14} /> Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      title: "Request resubmission?",
                      description: `Ask ${r.user_email} to upload clearer or updated proof.`,
                      actionLabel: "Request Resubmission",
                      tone: "warn",
                      requireNote: true,
                      onConfirm: async (note) => {
                        await apiFetch(`/api/v1/admin/profile-verifications/${r.id}/reject`, {
                          method: "POST",
                          body: JSON.stringify({ decision: "needs_resubmission", note }),
                        });
                        setNotice(`Requested resubmission from ${r.user_email}.`);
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
                      title: r.status === "verified" ? "Revoke / Expire Verification?" : "Reject Verification?",
                      description: `Record reason for ${r.status === "verified" ? "revoking" : "rejecting"} ${r.user_email}.`,
                      actionLabel: r.status === "verified" ? "Confirm Revoke" : "Confirm Reject",
                      tone: "reject",
                      requireNote: true,
                      onConfirm: async (note) => {
                        await apiFetch(`/api/v1/admin/profile-verifications/${r.id}/reject`, {
                          method: "POST",
                          body: JSON.stringify({
                            decision: r.status === "verified" ? "expired" : "rejected",
                            note,
                          }),
                        });
                        setNotice(`Updated verification status for ${r.user_email}.`);
                        await refresh();
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B]/40 px-3.5 py-2 text-xs font-bold text-[#D34E5B]"
                >
                  <X size={14} /> {r.status === "verified" ? "Revoke" : "Reject"}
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
