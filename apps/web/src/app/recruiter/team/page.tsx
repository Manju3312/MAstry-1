"use client";

import { useEffect, useState, type FormEvent } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface TeamMember {
  id: string;
  user_id: string;
  full_name?: string;
  email: string;
  role: string;
  status: string;
}

interface TeamData {
  id: string;
  name: string;
  my_role?: string;
  team: TeamMember[];
}

export default function RecruiterTeamPage() {
  const [company, setCompany] = useState<TeamData | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("recruiter");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const orgs = await apiFetch<TeamData[]>("/api/v1/organizations/me").catch(() => []);
      if (orgs.length > 0) {
        setCompany(orgs[0]);
      } else {
        const data = await apiFetch<TeamData>("/api/v1/recruiter/company");
        setCompany(data);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load team.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (!company) return;
    setMsg("");
    setErr("");
    try {
      const res = await apiFetch<{ email: string }>(`/api/v1/organizations/${company.id}/members/invite`, {
        method: "POST",
        body: JSON.stringify({ email, role }),
      });
      setMsg(`Added ${res.email} to ${company.name} with role ${role.replaceAll("_", " ")}.`);
      setEmail("");
      await load();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Unable to add team member.");
    }
  }

  async function updateMember(memberId: string, patch: { role?: string; status?: string }) {
    if (!company) return;
    setBusyId(memberId);
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/v1/organizations/${company.id}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setMsg("Team member permissions updated.");
      await load();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Permission update failed.");
    } finally {
      setBusyId(null);
    }
  }

  const isCompanyAdmin = company?.my_role === "employer_admin" || !company?.my_role;

  return (
    <WorkspaceShell
      area="company_admin"
      title="Team & Recruiter Permissions"
      subtitle="Invite recruiters, manage organization permissions, and control active access."
    >
      {msg && <div className="mb-4 rounded-xl bg-[#138A62]/10 p-3 text-sm text-[#138A62]">{msg}</div>}
      {err && <div className="mb-4 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{err}</div>}
      {loading ? (
        <LoadingBlock label="Loading organization team..." />
      ) : !company ? (
        <Card>
          <p className="text-sm text-[#D34E5B]">No organization linked to your account yet.</p>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{company.name} Members</h2>
              <span className="text-xs text-[var(--mastry-muted)]">{company.team.length} members</span>
            </div>
            {company.team.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5"
              >
                <div>
                  <p className="text-sm font-bold">{m.full_name || m.email}</p>
                  <p className="text-xs text-[var(--mastry-muted)]">
                    {m.email} · {m.role.replaceAll("_", " ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={m.status} />
                  {isCompanyAdmin && (
                    <>
                      <select
                        disabled={busyId === m.id}
                        value={m.role}
                        onChange={(e) => void updateMember(m.id, { role: e.target.value })}
                        className="rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-2 py-1 text-xs font-semibold"
                      >
                        <option value="recruiter">Recruiter</option>
                        <option value="employer_admin">Employer Admin</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() =>
                          void updateMember(m.id, { status: m.status === "active" ? "suspended" : "active" })
                        }
                        className="rounded-lg border border-[var(--mastry-border)] px-2.5 py-1 text-xs font-semibold hover:border-[#075BCC]"
                      >
                        {m.status === "active" ? "Suspend" : "Activate"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </Card>

          <Card>
            <h2 className="text-base font-bold">Invite Recruiter / Admin</h2>
            <p className="mt-1 text-xs text-[var(--mastry-muted)]">
              Invited MAstry users receive organization access without Super Admin privileges.
            </p>
            <form onSubmit={invite} className="mt-3 space-y-3">
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Colleague MAstry email"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              >
                <option value="recruiter">Recruiter</option>
                <option value="employer_admin">Company Admin</option>
              </select>
              <button
                type="submit"
                disabled={!isCompanyAdmin}
                className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Add to Organization
              </button>
            </form>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
