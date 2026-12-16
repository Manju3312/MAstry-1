"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface TeamData {
  name: string;
  team: Array<{ id: string; user_id: string; role: string; status: string; email: string }>;
}

export default function RecruiterTeamPage() {
  const [company, setCompany] = useState<TeamData | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("recruiter");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<TeamData>("/recruiter/company");
      setCompany(data);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load team.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      const res = await apiFetch<{ email: string }>(`/recruiter/team/invite?email=${encodeURIComponent(email)}&role=${role}`, {
        method: "POST",
      });
      setMsg(`Added ${res.email} to ${company?.name}.`);
      setEmail("");
      await load();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Unable to add team member.");
    }
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title="Hiring Team"
      subtitle="Collaborate with hiring managers and fellow recruiters on candidate reviews."
    >
      {msg && <div className="mb-4 rounded-xl bg-[#138A62]/10 p-3 text-sm text-[#138A62]">{msg}</div>}
      {err && <div className="mb-4 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{err}</div>}
      {loading ? (
        <LoadingBlock label="Loading recruiter team..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2 space-y-3">
            <h2 className="text-base font-bold">Organization Members</h2>
            {company?.team.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-xl border border-[var(--mastry-border)] p-3">
                <div>
                  <p className="text-sm font-bold">{m.email}</p>
                  <p className="text-xs capitalize text-[var(--mastry-muted)]">{m.role.replaceAll("_", " ")}</p>
                </div>
                <StatusBadge status={m.status} />
              </div>
            ))}
          </Card>

          <Card>
            <h2 className="text-base font-bold">Add Recruiter Member</h2>
            <form onSubmit={(e) => void invite(e)} className="mt-3 space-y-3">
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
                <option value="employer_admin">Employer Admin</option>
              </select>
              <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white">
                Add to Organization
              </button>
            </form>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
