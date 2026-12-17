"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { Card, EmptyState, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface RoleRequestRow {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  email_verified: boolean;
  requested_role: string;
  organization_id?: string | null;
  organization_name?: string | null;
  organization_status?: string | null;
  status: string;
  applicant_note?: string | null;
  review_note?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export default function AdminRoleRequestsPage() {
  const [rows, setRows] = useState<RoleRequestRow[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<RoleRequestRow[]>(
        `/api/v1/admin/role-requests${filter ? `?status=${encodeURIComponent(filter)}` : ""}`
      );
      setRows(data);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  return (
    <WorkspaceShell
      area="admin"
      title="Elevated Role Approvals"
      subtitle="Review Recruiter, Company Admin, and Institution Admin access requests before granting privileges."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["pending", "approved", "rejected", ""].map((tab) => (
            <button
              key={tab || "all"}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize ${
                filter === tab
                  ? "bg-[#075BCC] text-white"
                  : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)]"
              }`}
            >
              {tab || "All Requests"}
            </button>
          ))}
        </div>
        {notice && (
          <span className="rounded-xl bg-[#138A62]/10 px-3 py-1.5 text-xs font-semibold text-[#138A62]">{notice}</span>
        )}
      </div>

      {loading ? (
        <LoadingBlock label="Loading account role requests..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No role requests in this view"
          description="Elevated role requests from signup or settings appear here for Super Admin review."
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
                    status={r.status === "pending" ? "pending_approval" : r.status}
                  />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {r.user_email} · Requested Role:{" "}
                  <span className="font-bold capitalize text-[var(--mastry-text)]">
                    {r.requested_role.replace(/_/g, " ")}
                  </span>
                  {r.organization_name && (
                    <>
                      {" "}
                      · Org: <span className="font-semibold text-[var(--mastry-text)]">{r.organization_name}</span> (
                      {r.organization_status || "pending"})
                    </>
                  )}
                </p>
                {r.applicant_note && <p className="text-xs text-[var(--mastry-text)]">{r.applicant_note}</p>}
                <p className="text-[11px] text-[var(--mastry-muted)]">
                  Submitted {new Date(r.created_at).toLocaleString()}
                  {r.reviewed_at ? ` · Reviewed ${new Date(r.reviewed_at).toLocaleString()}` : ""}
                </p>
                {r.review_note && (
                  <p className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-2 text-xs">
                    <strong>Decision Note:</strong> {r.review_note}
                  </p>
                )}
              </div>

              {r.status === "pending" && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Approve ${r.requested_role.replace(/_/g, " ")} role?`,
                        description: `This will activate ${r.requested_role.replace(/_/g, " ")} permissions for ${r.user_email} and record an audit entry.`,
                        actionLabel: "Confirm Role Approval",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/role-requests/${r.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note }),
                          });
                          setNotice(`Approved ${r.requested_role.replace(/_/g, " ")} for ${r.user_email}.`);
                          await load();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white"
                  >
                    <Check size={14} /> Approve Role
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Reject ${r.requested_role.replace(/_/g, " ")} request?`,
                        description: `Provide a clear reason for rejecting ${r.user_email}. The user will retain basic Student access unless suspended.`,
                        actionLabel: "Confirm Rejection",
                        tone: "reject",
                        requireNote: true,
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/role-requests/${r.id}/reject`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "reject", note }),
                          });
                          setNotice(`Rejected role request for ${r.user_email}.`);
                          await load();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B]/40 px-4 py-2 text-xs font-bold text-[#D34E5B]"
                  >
                    <X size={14} /> Reject
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <ReviewActionModal action={modal} onClose={() => setModal(null)} />
    </WorkspaceShell>
  );
}
