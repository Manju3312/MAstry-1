"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { Card, EmptyState, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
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

export default function AdminInstitutionVerificationsPage() {
  const [rows, setRows] = useState<OrgVerificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<OrgVerificationRow[]>(
        "/api/v1/admin/organization-verifications?kind=institution"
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
  }, []);

  return (
    <WorkspaceShell
      area="admin"
      title="Institution Verification Reviews"
      subtitle="Verify colleges, universities, and placement cells after inspecting official domain & accreditation proof."
    >
      {notice && (
        <div className="mb-4 rounded-xl bg-[#138A62]/10 p-3 text-xs font-semibold text-[#138A62]">{notice}</div>
      )}

      {loading ? (
        <LoadingBlock label="Loading institution verification dossiers..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No institution verification submissions"
          description="Institution verification dossiers submitted by college administrators will appear here."
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold">{row.organization_name}</h3>
                  <VerificationBadge
                    status={
                      row.organization_status === "verified"
                        ? "verified_institution"
                        : row.status === "pending"
                        ? "pending_verification"
                        : row.status
                    }
                  />
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  {row.official_email} {row.website ? `· ${row.website}` : ""} · Ref:{" "}
                  <strong className="text-[var(--mastry-text)]">{row.registration_ref}</strong>
                </p>
                <p className="text-xs">{row.document_notes}</p>
                <p className="text-[11px] text-[var(--mastry-muted)]">
                  Submitted by {row.submitted_by_email} on {new Date(row.created_at).toLocaleString()}
                </p>
                {row.evidence_url && (
                  <a
                    href={row.evidence_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#075BCC] hover:underline"
                  >
                    Inspect Private Accreditation Proof <ExternalLink size={12} />
                  </a>
                )}
                {row.review_note && (
                  <p className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-2 text-xs">
                    <strong>Review Note:</strong> {row.review_note}
                  </p>
                )}
              </div>

              {row.status === "pending" && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Verify ${row.organization_name}?`,
                        description: "Grants Verified Institution badge and activates institutional campus portal privileges.",
                        actionLabel: "Approve Institution",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organization-verifications/${row.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note }),
                          });
                          setNotice(`Verified institution ${row.organization_name}.`);
                          await load();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-4 py-2 text-xs font-bold text-white"
                  >
                    <Check size={14} /> Verify Institution
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Reject ${row.organization_name}?`,
                        description: "Provide reason for rejecting institution verification.",
                        actionLabel: "Confirm Reject",
                        tone: "reject",
                        requireNote: true,
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organization-verifications/${row.id}/reject`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "reject", note }),
                          });
                          setNotice(`Rejected verification for ${row.organization_name}.`);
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
