"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { AlertBanner, Card, EmptyState, FilterTabs, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminOrg {
  id: string;
  kind: string;
  name: string;
  legal_name: string;
  official_email: string;
  website: string | null;
  verification_status: string;
}

const ORG_FILTER_TABS = [
  { value: "", label: "All Organizations" },
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
];

export default function AdminOrganizationsPage() {
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminOrg[]>("/api/v1/admin/organizations");
      setOrgs(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    apiFetch<AdminOrg[]>("/api/v1/admin/organizations")
      .then((data) => {
        if (alive) setOrgs(data);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Unable to load organizations.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible = filter ? orgs.filter((o) => o.verification_status === filter) : orgs;

  return (
    <WorkspaceShell
      area="admin"
      title="Organizations Registry"
      subtitle="Audit and govern employers and academic institutions registered on MAstry™."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs tabs={ORG_FILTER_TABS} value={filter} onChange={setFilter} />
        {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
      </div>

      {error && (
        <AlertBanner tone="error" className="mb-4">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <LoadingBlock label="Loading organizations..." />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No organizations match this filter"
          description="Registered companies and educational institutions appear here."
        />
      ) : (
        <div className="grid gap-4">
          {visible.map((o) => (
            <Card key={o.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold">{o.name}</h3>
                  <VerificationBadge
                    status={
                      o.verification_status === "verified"
                        ? o.kind === "institution"
                          ? "verified_institution"
                          : "verified_company"
                        : o.verification_status === "pending"
                        ? "pending_verification"
                        : o.verification_status
                    }
                  />
                  <span className="rounded bg-[var(--mastry-bg)] px-2 py-0.5 text-xs capitalize text-[var(--mastry-muted)]">
                    {o.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  Legal: {o.legal_name} · {o.official_email} {o.website ? `· ${o.website}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {o.verification_status !== "verified" && (
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Verify ${o.name}?`,
                        description: "Activates organization status and linked member access with an audit log.",
                        actionLabel: "Verify Organization",
                        tone: "approve",
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organizations/${o.id}/decision`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "approve", note: note || "Verified by admin" }),
                          });
                          setNotice(`Verified ${o.name}.`);
                          await refresh();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#138A62] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Check size={14} /> Verify
                  </button>
                )}
                {o.verification_status !== "rejected" && (
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        title: `Reject / Suspend ${o.name}?`,
                        description: "Marks the organization rejected and logs an audit reason.",
                        actionLabel: "Confirm Reject",
                        tone: "reject",
                        requireNote: true,
                        onConfirm: async (note) => {
                          await apiFetch(`/api/v1/admin/organizations/${o.id}/decision`, {
                            method: "POST",
                            body: JSON.stringify({ decision: "reject", note }),
                          });
                          setNotice(`Rejected ${o.name}.`);
                          await refresh();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D34E5B]/40 px-3.5 py-2 text-xs font-bold text-[#D34E5B]"
                  >
                    <X size={14} /> Reject
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ReviewActionModal action={modal} onClose={() => setModal(null)} />
    </WorkspaceShell>
  );
}
