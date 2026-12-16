"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark, Bot, MapPin, Search } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function DashboardJobsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  async function load() {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set("q", q);
      if (city) sp.set("city", city);
      const res = await apiFetch<{ items: any[] }>(`/api/v1/jobs?${sp.toString()}`);
      setItems(res.items || []);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Failed to load jobs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveJob(id: string) {
    try {
      const r = await apiFetch<{ saved: boolean }>(`/api/v1/saved-jobs/${id}`, { method: "POST" });
      setMsg(r.saved ? "Job saved to bookmarks." : "Removed from saved jobs.");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Unable to update bookmark.");
    }
  }

  return (
    <WorkspaceShell area="student" title="Jobs Marketplace" subtitle="Verified jobs matched to your default resume and eligibility.">
      <Card className="mb-5">
        <form onSubmit={(e) => { e.preventDefault(); void load(); }} className="flex flex-wrap gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--mastry-border)] px-3">
            <Search size={15} className="text-[var(--mastry-muted)]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search role, skill, company..." className="w-full bg-transparent py-2 text-sm outline-none" />
          </div>
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Location" className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white">Search</button>
        </form>
      </Card>
      {msg && <p className="mb-4 text-xs font-semibold text-[#138A62]">{msg}</p>}
      {loading ? <LoadingBlock /> : items.length === 0 ? (
        <EmptyState
          title="No verified jobs found"
          description="Try clearing search filters or check back after verified employers publish new openings."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((j) => (
            <Card key={j.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link href={`/dashboard/jobs/${j.id}`} className="text-base font-bold hover:text-[#075BCC]">{j.title}</Link>
                    <p className="text-xs text-[var(--mastry-muted)]">{j.company_name} · <MapPin size={11} className="inline" /> {j.city || j.work_mode}</p>
                  </div>
                  {j.match_preview && (
                    <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-xs font-bold text-[#075BCC]">
                      Match: {j.match_preview.score}%
                    </span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-[var(--mastry-muted)]">{j.description}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--mastry-border)] pt-3">
                <Link href={`/dashboard/ai-agent?jobId=${j.id}`} className="inline-flex items-center gap-1 rounded-xl bg-[#075BCC] px-3 py-1.5 text-xs font-semibold text-white">
                  <Bot size={13} /> Tailor &amp; Prepare
                </Link>
                <Link href={`/dashboard/jobs/${j.id}`} className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold">Details</Link>
                <button type="button" onClick={() => void saveJob(j.id)} className="inline-flex items-center gap-1 rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold">
                  <Bookmark size={13} /> Save
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
