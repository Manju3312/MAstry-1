"use client";

import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampaignRow {
  id: string;
  title: string;
  role_title: string | null;
  min_cgpa: number | null;
  graduation_year: number | null;
  status: string;
}

export default function CampusPlacementsPage() {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [title, setTitle] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [gradYear, setGradYear] = useState("2027");
  const [minCgpa, setMinCgpa] = useState("7.0");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const rows = await apiFetch<CampaignRow[]>("/campus/campaigns");
      setCampaigns(rows);
    } catch {
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createCampaign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch(
        `/campus/campaigns?title=${encodeURIComponent(title)}&role_title=${encodeURIComponent(roleTitle)}&graduation_year=${gradYear}&min_cgpa=${minCgpa}`,
        { method: "POST" }
      );
      setTitle("");
      setRoleTitle("");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to create placement campaign.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title="Campus Placement Campaigns"
      subtitle="Organize batch-specific placement drives and eligibility thresholds."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-3">
          <h2 className="text-base font-bold">Active & Past Placement Drives</h2>
          {loading ? (
            <LoadingBlock label="Loading campaigns..." />
          ) : campaigns.length === 0 ? (
            <p className="text-sm text-[var(--mastry-muted)]">No campaigns created yet.</p>
          ) : (
            campaigns.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-[var(--mastry-border)] p-3.5">
                <div>
                  <h3 className="text-sm font-bold">{c.title}</h3>
                  <p className="text-xs text-[var(--mastry-muted)]">
                    Role: {c.role_title || "Multiple"} • Batch {c.graduation_year || "All"} • Min CGPA {c.min_cgpa ?? "N/A"}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))
          )}
        </Card>

        <Card>
          <h2 className="text-base font-bold">Launch Placement Campaign</h2>
          <form onSubmit={(e) => void createCampaign(e)} className="mt-3 space-y-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Campaign title (e.g. 2027 Summer Internships)"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Target Role (e.g. Software / AI Intern)"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={gradYear}
                onChange={(e) => setGradYear(e.target.value)}
                placeholder="Batch Year"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.1"
                value={minCgpa}
                onChange={(e) => setMinCgpa(e.target.value)}
                placeholder="Min CGPA"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white">
              Create Campaign
            </button>
          </form>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
