"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  account_type: string;
  email_verified: boolean;
  status: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<AdminUser[]>("/admin/users");
      setUsers(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function setStatus(userId: string, status: "active" | "suspended") {
    setError("");
    try {
      await apiFetch(`/admin/users/${userId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not update user status.");
    }
  }

  return (
    <WorkspaceShell
      area="admin"
      title="User Accounts"
      subtitle="Audit account status across students, recruiters, institutions, and admins."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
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
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-[var(--mastry-border)]">
                    <td className="py-2.5 font-semibold">{u.full_name}</td>
                    <td className="py-2.5 text-xs">{u.email}</td>
                    <td className="py-2.5 text-xs capitalize">{u.account_type.replaceAll("_", " ")}</td>
                    <td className="py-2.5">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="py-2.5 text-right">
                      {u.account_type !== "admin" && (
                        <button
                          onClick={() => void setStatus(u.id, u.status === "active" ? "suspended" : "active")}
                          className="rounded-lg border border-[var(--mastry-border)] px-3 py-1 text-xs font-semibold hover:border-[#075BCC]"
                        >
                          {u.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </WorkspaceShell>
  );
}
