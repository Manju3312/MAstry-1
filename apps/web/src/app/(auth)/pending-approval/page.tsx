"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Clock, ShieldAlert } from "lucide-react";
import { VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch, clearSessionToken } from "@/lib/api";
import { homeHrefForUser, type WorkspaceUser } from "@/lib/roles";

interface RoleReqItem {
  id: string;
  requested_role: string;
  organization_id: string | null;
  organization_name: string | null;
  status: string;
  review_note: string | null;
  created_at: string;
}

export default function PendingApprovalPage() {
  const router = useRouter();
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [requests, setRequests] = useState<RoleReqItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<WorkspaceUser>("/api/v1/users/me").catch(() => null),
      apiFetch<RoleReqItem[]>("/api/v1/roles/requests/me").catch(() => []),
    ])
      .then(([u, reqs]) => {
        setUser(u);
        setRequests(reqs || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const workspaceHref = homeHrefForUser(user, { respectPending: false });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C47A13]/15 text-[#C47A13]">
          <Clock size={22} />
        </div>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Account Role Approval Status</h1>
          <p className="text-xs text-[var(--mastry-muted)]">
            Elevated roles require Super Admin verification before privileged access is granted.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--mastry-muted)]">Checking approval status...</p>
      ) : (
        <div className="space-y-3">
          {user && (
            <div className="rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] p-3 text-xs">
              <div className="font-bold">{user.full_name} ({user.email})</div>
              <div className="mt-1 text-[var(--mastry-muted)]">
                Current active roles: <span className="font-bold text-[#0056C8]">{(user.active_roles || ["student"]).join(", ")}</span>
              </div>
            </div>
          )}

          {requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--mastry-border)] p-4 text-xs text-[var(--mastry-muted)]">
              No elevated role requests on file yet. You currently have active Student access.
            </div>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--mastry-border)] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold capitalize">{r.requested_role.replaceAll("_", " ")}</span>
                    <VerificationBadge status={r.status === "pending" ? "pending_approval" : r.status} />
                  </div>
                  {r.organization_name && (
                    <div className="mt-1 text-[var(--mastry-muted)]">Organization: {r.organization_name}</div>
                  )}
                  {r.review_note && (
                    <div className="mt-1 flex items-start gap-1 text-[#D34E5B]">
                      <ShieldAlert size={13} className="mt-0.5 shrink-0" />
                      <span>Reviewer note: {r.review_note}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              href={workspaceHref}
              className="flex-1 rounded-xl bg-[#0056C8] py-2.5 text-center text-xs font-extrabold text-white hover:bg-[#031B4E]"
            >
              Open Active Workspace
            </Link>
            <button
              type="button"
              onClick={() => {
                clearSessionToken();
                router.replace("/login");
              }}
              className="rounded-xl border border-[var(--mastry-border)] px-4 py-2.5 text-xs font-bold text-[var(--mastry-muted)]"
            >
              Switch Account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
