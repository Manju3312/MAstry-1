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
  const [employmentType, setEmploymentType] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  async function load(overrideQ?: string) {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      const queryVal = overrideQ !== undefined ? overrideQ : q;
      if (queryVal) sp.set("q", queryVal);
      if (city) sp.set("city", city);
      if (employmentType) sp.set("employment_type", employmentType);
      const res = await apiFetch<{ items: any[] }>(`/api/v1/jobs?${sp.toString()}`);
      setItems(res.items || []);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Failed to load jobs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get("q") || "";
    if (initialQ) setQ(initialQ);
    void load(initialQ);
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

  const filterChips = [
    { label: "All Jobs", value: "" },
    { label: "Internships", value: "internship" },
    { label: "Full-time", value: "full_time" },
    { label: "Fresher", value: "fresher" },
  ];

  return (
    <WorkspaceShell area="student" title="Find Jobs" subtitle="Verified opportunities matched to your default resume and eligibility.">
      <div className="mb-4 flex flex-wrap gap-2">
        {filterChips.map((chip) => {
          const active = employmentType === chip.value;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                setEmploymentType(chip.value);
                setTimeout(() => void load(), 0);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                active
                  ? "bg-[#0056C8] text-white shadow-sm"
                  : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)] hover:border-[#0056C8]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      <Card className="mb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--mastry-border)] px-3">
            <Search size={15} className="text-[var(--mastry-muted)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by role, company or skills..."
              className="w-full bg-transparent py-2 text-sm outline-none"
            />
          </div>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Location"
            className="rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-xl bg-[#0056C8] px-4 py-2 text-sm font-bold text-white hover:bg-[#031B4E]">
            Search
          </button>
        </form>
      </Card>

      {msg && <p className="mb-4 text-xs font-semibold text-[#138A62]">{msg}</p>}

      {loading ? (
        <LoadingBlock label="Searching verified openings..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No verified jobs found"
          description="Try clearing search filters or check back after verified employers publish new openings."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((j) => (
            <Card key={j.id} className="flex flex-col justify-between transition hover:border-[#0056C8]">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF8FF] text-sm font-extrabold text-[#0056C8]">
                      {(j.company_name || "M")[0].toUpperCase()}
                    </div>
                    <div>
                      <Link href={`/dashboard/jobs/${j.id}`} className="text-base font-extrabold hover:text-[#0056C8]">
                        {j.title}
                      </Link>
                      <p className="text-xs text-[var(--mastry-muted)]">
                        {j.company_name} · <MapPin size={11} className="inline" /> {j.city || j.work_mode}
                      </p>
                    </div>
                  </div>
                  {j.match_preview && (
                    <span className="tabular-nums rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-bold text-[#138A62]">
                      {j.match_preview.score}% Match
                    </span>
                  )}
                </div>
                <p className="mt-2.5 line-clamp-2 text-xs text-[var(--mastry-muted)]">{j.description}</p>
                {(j.required_skills || []).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {j.required_skills.slice(0, 3).map((s: string) => (
                      <span
                        key={s}
                        className="rounded-md bg-[var(--mastry-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mastry-muted)]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--mastry-border)] pt-3">
                <Link
                  href={`/dashboard/ai-agent?jobId=${j.id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                >
                  <Bot size={13} /> Tailor &amp; Prepare
                </Link>
                <Link
                  href={`/dashboard/jobs/${j.id}`}
                  className="rounded-xl border border-[var(--mastry-border)] px-3.5 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                >
                  Details
                </Link>
                <button
                  type="button"
                  onClick={() => void saveJob(j.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold hover:border-[#0056C8]"
                >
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
