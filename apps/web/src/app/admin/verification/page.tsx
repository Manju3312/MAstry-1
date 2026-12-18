"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { AlertBanner, Card, EmptyState, FilterTabs, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface OrgVerificationRow {
  id: string;
  organization_id: string;
  kind: string;
  organization_name: string;
  official_email: string;
  website?: string | null;
  organization_status: string;
  submitted_by_email: string;
  registration_ref: string;
  document_notes: string;
  status: string;
  review_note?: string | null;
  reviewed_at?: string | null;
  evidence_url?: string | null;
  created_at: string;
}

const ORG_TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All Dossiers" },
];

export default function AdminVerificationQueuePage() {
  const [rows, setRows] = useState<OrgVerificationRow[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function refresh(targetFilter = filter) {
    setLoading(true);
    try {
      const data = await apiFetch<OrgVerificationRow[]>(
        "/api/v1/admin/organization-verifications?kind=employer"
      );
      setRows(targetFilter ? data.filter((d) => d.status === targetFilter) : data);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    apiFetch<OrgVerificationRow[]>("/api/v1/admin/organization-verifications?kind=employer")
      .then((data) => {
        if (alive) setRows(filter ? data.filter((d) => d.status === filter) : data);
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
      title="Company Verification Queue"
      subtitle="Review employer CIN/GSTIN references and private incorporation evidence before granting Verified Company badges."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          tabs={ORG_TABS}
          value={filter}
          onChange={(next) => {
            setLoading(true);
            setFilter(next);
          }}
        />
        {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
      </div>

      {loading ? (
        <LoadingBlock label="Checking company verification queue..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Company verification queue is clear"
          description="No employer verification dossiers match the active filter."
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((o) => (
            <Card key={o.id} className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold">{o.organization_name}</h3>
                  <VerificationBadge
                    status={
                      o.organization_status === "verified"
                        ? "verified_company"
                        : o.status === "pending"
                        ? "pending_verification"
                        : o.status
                    }
                  />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {o.official_email} {o.website ? `· ${o.website}` : ""} · Ref:{" "}
                  <strong className="text-[var(--mastry-text)]">{o.registration_ref || "—"}</strong>
                </p>
                {o.document_notes && <p className="text-xs">{o.document_notes}</p>}
                <p className="text-[11px] text-[var(--mastry-muted)]">
                  Submitted by {o.submitted_by_email} · {new Date(o.created_at).toLocaleString()}
                </p>
                {o.evidence_url && (
                  <a
                    href={o.evidence_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#075BCC] hover:underline"
                  >
                    View Private Evidence (5 min signed URL) <ExternalLink size={12} />
                  </a>
                )}
                {o.review_note && (
                  <p className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-2 text-xs">
                    <strong>Review Feedback:</strong> {o.review_note}
                  </p>
                )}
              </div>

              {o.status === "pending" && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Verify ${o.organization_name}?`,
                        description: "Grants Verified Company badge and enables verified job submissions for this employer.",
                        actionLabel: "Approve Company",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organization-verifications/${o.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note }),
                          });
                          setNotice(`Approved ${o.organization_name}.`);
                          await refresh();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white"
                  >
                    <Check size={14} /> Verify Company
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Reject ${o.organization_name}?`,
                        description: "Record clear verification feedback so the employer understands what failed.",
                        actionLabel: "Confirm Rejection",
                        tone: "reject",
                        requireNote: true,
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organization-verifications/${o.id}/reject`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "reject", note }),
                          });
                          setNotice(`Rejected ${o.organization_name}.`);
                          await refresh();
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
