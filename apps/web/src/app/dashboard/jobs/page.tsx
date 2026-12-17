"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark, Bot, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function DashboardJobsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  async function load(opts?: { q?: string; emp?: string; mode?: string }) {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      const queryVal = opts?.q !== undefined ? opts.q : q;
      const empVal = opts?.emp !== undefined ? opts.emp : employmentType;
      const modeVal = opts?.mode !== undefined ? opts.mode : workMode;
      if (queryVal) sp.set("q", queryVal);
      if (city) sp.set("city", city);
      if (empVal) sp.set("employment_type", empVal);
      if (modeVal) sp.set("work_mode", modeVal);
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
    void load({ q: initialQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveJob(id: string) {
    try {
      const r = await apiFetch<{ saved: boolean }>(`/api/v1/saved-jobs/${id}`, { method: "POST" });
      setSavedIds((prev) => ({ ...prev, [id]: r.saved }));
      setMsg(r.saved ? "Job saved to bookmarks." : "Removed from saved jobs.");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Unable to update bookmark.");
    }
  }

  const filterChips = [
    { label: "All Jobs", emp: "", mode: "" },
    { label: "Internships", emp: "internship", mode: "" },
    { label: "Full-time", emp: "full_time", mode: "" },
    { label: "Remote", emp: "", mode: "remote" },
  ];

  return (
    <WorkspaceShell area="student" title="Find Jobs" subtitle="Verified jobs matched to your default resume and eligibility.">
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Horizontal Pill Bar matching Find Jobs panel */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {filterChips.map((chip) => {
              const active = employmentType === chip.emp && workMode === chip.mode;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setEmploymentType(chip.emp);
                    setWorkMode(chip.mode);
                    void load({ emp: chip.emp, mode: chip.mode });
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#0056C8] text-white shadow-sm"
                      : "border border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)] hover:border-[#0056C8]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            <Link
              href="/dashboard/opportunities"
              className="rounded-full border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-4 py-1.5 text-xs font-bold text-[var(--mastry-muted)] hover:border-[#0056C8] hover:text-[#0056C8]"
            >
              Hackathons &amp; Events →
            </Link>
          </div>
        </div>

        {/* Clean Rounded Search Input + Filter Drawer Toggle */}
        <Card className="p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--mastry-border)] bg-[#F5F8FF] px-3.5 py-2 dark:bg-[#0B1730]">
              <Search size={15} className="shrink-0 text-[var(--mastry-muted)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by role, company or skills..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              aria-label="Toggle location filter"
              className={`rounded-xl border p-2.5 transition ${
                showFilters
                  ? "border-[#0056C8] bg-[#EBF2FF] text-[#0056C8]"
                  : "border-[var(--mastry-border)] bg-[var(--mastry-card)] text-[var(--mastry-muted)] hover:border-[#0056C8]"
              }`}
            >
              <SlidersHorizontal size={16} />
            </button>
            <button type="submit" className="rounded-xl bg-[#0056C8] px-5 py-2 text-sm font-bold text-white hover:bg-[#031B4E]">
              Search
            </button>
          </form>

          {showFilters && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--mastry-border)] pt-3">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Filter by city (e.g. Hyderabad, Bengaluru)"
                className="flex-1 rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  setCity("");
                  setQ("");
                  setEmploymentType("");
                  setWorkMode("");
                  void load({ q: "", emp: "", mode: "" });
                }}
                className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-bold text-[var(--mastry-muted)]"
              >
                Reset
              </button>
            </div>
          )}
        </Card>

        {msg && <p className="text-xs font-bold text-[#138A62]">{msg}</p>}

        {loading ? (
          <LoadingBlock label="Searching verified openings..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No verified jobs found"
            description="Try clearing search filters or check back after verified employers publish new openings."
          />
        ) : (
          <div className="space-y-3">
            {items.map((j) => {
              const isSaved = Boolean(savedIds[j.id]);
              return (
                <Card key={j.id} className="transition hover:border-[#0056C8]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] text-base font-extrabold text-[#0056C8]">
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

                    {j.match_preview ? (
                      <span className="tabular-nums rounded-full bg-[#138A62]/12 px-2.5 py-0.5 text-xs font-bold text-[#138A62]">
                        {j.match_preview.score}% Match
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-xs font-bold text-[#0056C8]">
                        Verified
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs text-[var(--mastry-muted)]">{j.description}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mastry-border)] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-md bg-[#F5F8FF] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--mastry-muted)] dark:bg-[#132852]">
                        {(j.employment_type || "role").replaceAll("_", " ")}
                      </span>
                      {(j.required_skills || []).slice(0, 3).map((s: string) => (
                        <span
                          key={s}
                          className="rounded-md bg-[#F5F8FF] px-2 py-0.5 text-[11px] font-semibold text-[#0056C8] dark:bg-[#132852]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/dashboard/ai-agent?jobId=${j.id}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#0056C8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#031B4E]"
                      >
                        <Bot size={13} /> Tailor &amp; Apply
                      </Link>
                      <button
                        type="button"
                        onClick={() => void saveJob(j.id)}
                        aria-label="Bookmark job"
                        className={`rounded-xl border p-1.5 transition ${
                          isSaved
                            ? "border-[#0056C8] bg-[#EBF2FF] text-[#0056C8]"
                            : "border-[var(--mastry-border)] text-[var(--mastry-muted)] hover:border-[#0056C8]"
                        }`}
                      >
                        <Bookmark size={14} fill={isSaved ? "currentColor" : "none"} />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
