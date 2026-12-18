"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { ReviewActionModal, type ReviewActionState } from "@/components/admin/ReviewActionModal";
import { AlertBanner, Card, FilterTabs, LoadingBlock, StatusBadge, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  account_type: string;
  email_verified: boolean;
  status: string;
}

const USER_TABS = [
  { value: "", label: "All Accounts" },
  { value: "student", label: "Students" },
  { value: "recruiter", label: "Recruiters" },
  { value: "employer", label: "Company Admins" },
  { value: "institution", label: "Institutions" },
  { value: "suspended", label: "Suspended" },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<ReviewActionState | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminUser[]>("/api/v1/admin/users");
      setUsers(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    apiFetch<AdminUser[]>("/api/v1/admin/users")
      .then((data) => {
        if (alive) setUsers(data);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load users.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible =
    filter === "suspended"
      ? users.filter((u) => u.status === "suspended")
      : filter
      ? users.filter((u) => u.account_type === filter)
      : users;

  return (
    <WorkspaceShell
      area="admin"
      title="User Accounts"
      subtitle="Audit account status across students, recruiters, company admins, institutions, and admins."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs tabs={USER_TABS} value={filter} onChange={setFilter} />
        {notice && <AlertBanner tone="success">{notice}</AlertBanner>}
      </div>

      {error && (
        <AlertBanner tone="error" className="mb-4">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <LoadingBlock label="Loading platform users..." />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--mastry-border)] text-xs text-[var(--mastry-muted)]">
                  <th className="py-2">Name</th>
                  <th className="py-2">Email</th>
                  <th className="py-2">Role</th>
                  <th className="py-2">Email Trust</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => {
                  const nextStatus = u.status === "active" ? "suspended" : "active";
                  return (
                    <tr key={u.id} className="border-b border-[var(--mastry-border)] last:border-0">
                      <td className="py-2.5 font-semibold">{u.full_name}</td>
                      <td className="py-2.5 text-xs">{u.email}</td>
                      <td className="py-2.5 text-xs capitalize">{u.account_type.replaceAll("_", " ")}</td>
                      <td className="py-2.5">
                        <VerificationBadge status={u.email_verified ? "email_verified" : "not_verified"} />
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="py-2.5 text-right">
                        {u.account_type !== "admin" && (
                          <button
                            type="button"
                            onClick={() =>
                              setModal({
                                title:
                                  nextStatus === "suspended"
                                    ? `Suspend ${u.email}?`
                                    : `Reactivate ${u.email}?`,
                                description:
                                  nextStatus === "suspended"
                                    ? "Blocks protected workspace access while preserving audit history."
                                    : "Restores normal workspace sign-in access.",
                                actionLabel: nextStatus === "suspended" ? "Confirm Suspend" : "Confirm Reactivate",
                                tone: nextStatus === "suspended" ? "reject" : "approve",
                                requireNote: nextStatus === "suspended",
                                onConfirm: async () => {
                                  await apiFetch(`/api/v1/admin/users/${u.id}/status`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ status: nextStatus }),
                                  });
                                  setNotice(`Updated ${u.email} status to ${nextStatus}.`);
                                  await refresh();
                                },
                              })
                            }
                            className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-semibold hover:border-[#075BCC]"
                          >
                            {u.status === "active" ? "Suspend" : "Activate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ReviewActionModal action={modal} onClose={() => setModal(null)} />
    </WorkspaceShell>
  );
}
