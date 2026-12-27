"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  Bookmark,
  BriefcaseBusiness,
  Filter,
  IndianRupee,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import { apiFetch, type JobItem } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import { useRealtimeTopics, useSupabaseTableChanges } from "@/lib/realtime";

const POPULAR_CITIES = ["Bengaluru", "Hyderabad", "Mumbai", "Pune", "Delhi NCR", "Chennai"];

const WORK_MODES = [
  { value: "", label: "All Modes" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
];

export interface JobsListPageProps {
  defaultMode?: string;
  defaultCity?: string;
  pageHeading?: string;
  pageSubtitle?: string;
}

function JobsPageInner({
  defaultMode = "",
  defaultCity = "",
  pageHeading = "Verified Opportunities",
  pageSubtitle,
}: JobsListPageProps) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const initialCity = searchParams.get("city") || defaultCity;
  const initialMode = searchParams.get("work_mode") || defaultMode;

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(initialQ);
  const [city, setCity] = useState(initialCity);
  const [mode, setMode] = useState(initialMode);
  const [savedNotice, setSavedNotice] = useState("");

  const fetchJobs = useCallback(async (qVal: string, cityVal: string, modeVal: string, syncUrl = false) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (qVal.trim()) params.set("q", qVal.trim());
    if (cityVal.trim()) params.set("city", cityVal.trim());
    if (modeVal) params.set("work_mode", modeVal);
    if (syncUrl) {
      const qs = params.toString();
      router.replace(qs ? `/jobs?${qs}` : "/jobs", { scroll: false });
    }
    try {
      const data = await apiFetch<{ items: JobItem[] }>(`/jobs?${params.toString()}`, {
        skipAuth: true,
      });
      setJobs(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load jobs.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useRealtimeTopics(["public:marketplace"], (msg) => {
    if (msg.event === "job.published") {
      void fetchJobs(query, city, mode);
    }
  });
  useSupabaseTableChanges(["jobs"], () => {
    void fetchJobs(query, city, mode);
  });

  useEffect(() => {
    let active = true;
    async function init() {
      const params = new URLSearchParams();
      if (initialQ.trim()) params.set("q", initialQ.trim());
      if (initialCity.trim()) params.set("city", initialCity.trim());
      if (initialMode) params.set("work_mode", initialMode);
      try {
        const data = await apiFetch<{ items: JobItem[] }>(`/jobs?${params.toString()}`, { skipAuth: true });
        if (active) setJobs(data.items || []);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load jobs.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [initialQ, initialCity, initialMode]);

  async function handleSave(jobId: string) {
    if (!user) {
      setSavedNotice("Please sign in to save positions to your account.");
      return;
    }
    try {
      const res = await apiFetch<{ saved: boolean; job_id: string }>(`/saved-jobs/${jobId}`, { method: "POST" });
      setSavedNotice(res.saved ? "Position saved to your Saved Jobs." : "Position removed from Saved Jobs.");
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : "Unable to save position.");
    }
  }

  function resetFilters() {
    setQuery("");
    setCity("");
    setMode("");
    void fetchJobs("", "", "", true);
  }

  const hasActiveFilters = Boolean(query || city || mode);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Compact Naukri Pill Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchJobs(query, city, mode, true);
        }}
        className="naukri-search-bar flex flex-col gap-2 rounded-3xl border border-[#E7E7F1] bg-white p-2.5 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:py-2 sm:pl-6 sm:pr-2"
      >
        <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5 sm:px-0">
          <Search className="h-4 w-4 shrink-0 text-[#717B9E]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search role, skill, or company"
            className="w-full bg-transparent text-sm text-[#121224] placeholder:text-[#717B9E] outline-none"
          />
        </div>
        <div className="hidden h-6 w-px bg-[#E7E7F1] sm:mx-4 sm:block" />
        <div className="flex items-center gap-2 px-3 py-1.5 sm:w-48 sm:px-0">
          <MapPin className="h-4 w-4 shrink-0 text-[#717B9E]" />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Location (e.g. Bengaluru)"
            className="w-full bg-transparent text-sm text-[#121224] placeholder:text-[#717B9E] outline-none"
          />
        </div>
        <div className="hidden h-6 w-px bg-[#E7E7F1] sm:mx-4 sm:block" />
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          aria-label="Work mode"
          className="rounded-xl bg-[#F7F8FA] px-3 py-2 text-sm font-medium text-[#474D6A] outline-none sm:w-32 sm:bg-transparent sm:px-1"
        >
          {WORK_MODES.map((m) => (
            <option key={m.value || "all"} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-full bg-[#275DF5] px-7 py-2.5 text-sm font-bold text-white transition hover:bg-[#1E4AD4]"
        >
          Search
        </button>
      </form>

      {/* Main 2-Column Naukri Layout */}
      <div className="mt-7 grid gap-6 lg:grid-cols-12">
        {/* Left Sticky Filter Sidebar */}
        <aside className="space-y-4 lg:col-span-3">
          <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between border-b border-[#E7E7F1] pb-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#121224]">
                <Filter className="h-4 w-4 text-[#275DF5]" />
                All Filters
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-[#275DF5] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Work Mode */}
            <div className="mt-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#121224]">
                Work Mode
              </p>
              <div className="mt-2.5 space-y-2">
                {WORK_MODES.map((m) => (
                  <label
                    key={m.value || "all"}
                    className="flex cursor-pointer items-center gap-2.5 text-sm text-[#474D6A] hover:text-[#121224]"
                  >
                    <input
                      type="radio"
                      name="work_mode"
                      checked={mode === m.value}
                      onChange={() => {
                        setMode(m.value);
                        void fetchJobs(query, city, m.value, true);
                      }}
                      className="h-4 w-4 accent-[#275DF5]"
                    />
                    <span className={mode === m.value ? "font-bold text-[#121224]" : ""}>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Quick Cities */}
            <div className="mt-5 border-t border-[#E7E7F1] pt-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#121224]">
                Popular Locations
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {POPULAR_CITIES.map((c) => {
                  const active = city.toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        const next = active ? "" : c;
                        setCity(next);
                        void fetchJobs(query, next, mode, true);
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? "border-[#275DF5] bg-[#EEF4FF] text-[#275DF5]"
                          : "border-[#E7E7F1] bg-[#F7F8FA] text-[#474D6A] hover:border-[#275DF5]"
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Match Callout inside Sidebar */}
            <div className="mt-5 rounded-2xl border border-[#E7E7F1] bg-gradient-to-br from-[#EEF4FF] to-[#FFF8F1] p-4">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#121224]">
                <Sparkles className="h-4 w-4 text-[#275DF5]" />
                MHAstry AI Match
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#474D6A]">
                Compare your resume against verified roles and tailor it for stronger ATS alignment.
              </p>
              <Link
                href="/ai?agent=job-matching&prompt=Match%20my%20resume%20to%20the%20best%20verified%20jobs%20currently%20open"
                className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-[#275DF5] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E4AD4]"
              >
                Match My Resume
              </Link>
            </div>
          </div>
        </aside>

        {/* Right Naukri Stacked Job Feed */}
        <section className="lg:col-span-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold text-[#121224]">
                {pageHeading}
              </h1>
              <p className="text-xs text-[#474D6A]">
                {loading
                  ? "Loading verified positions…"
                  : pageSubtitle
                    ? `${jobs.length} position${jobs.length === 1 ? "" : "s"} · ${pageSubtitle}`
                    : `${jobs.length} verified position${jobs.length === 1 ? "" : "s"} found`}
                {hasActiveFilters && !pageSubtitle ? " matching your filters" : ""}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full border border-[#E7E7F1] bg-white px-4 py-1.5 text-xs font-bold text-[#275DF5] hover:border-[#275DF5]"
              >
                Reset Filters
              </button>
            )}
          </div>

          {savedNotice && (
            <div className="mb-4 rounded-xl border border-[#275DF5]/25 bg-[#EEF4FF] px-4 py-2.5 text-xs font-semibold text-[#121224]">
              {savedNotice}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-3.5">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-40 animate-pulse rounded-2xl border border-[#E7E7F1] bg-white p-6"
                />
              ))
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CFD6EA] bg-white p-12 text-center">
                <BriefcaseBusiness className="mx-auto h-9 w-9 text-[#275DF5]" />
                <p className="mt-3 text-base font-extrabold text-[#121224]">
                  No verified positions match your current filters
                </p>
                <p className="mt-1 text-xs text-[#474D6A]">
                  Adjust your search criteria or prepare your resume with MHAstry AI for upcoming openings.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-full border border-[#275DF5] bg-white px-5 py-2 text-xs font-bold text-[#275DF5] hover:bg-[#EEF4FF]"
                    >
                      Reset Filters
                    </button>
                  )}
                  <Link
                    href="/ai/resumes"
                    className="rounded-full bg-[#275DF5] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E4AD4]"
                  >
                    Open Resume Studio
                  </Link>
                </div>
              </div>
            ) : (
              jobs.map((job) => (
                <article
                  key={job.id}
                  className="naukri-card rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <Link
                        href={`/jobs/${job.slug || job.id}`}
                        className="block text-lg font-extrabold text-[#121224] transition hover:text-[#275DF5]"
                      >
                        {job.title}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#474D6A]">
                        <span>{job.company_name}</span>
                        {job.company_verified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-bold text-[#275DF5]">
                            <BadgeCheck className="h-3 w-3" /> Verified
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="hidden h-12 w-12 items-center justify-center rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] text-base font-extrabold text-[#275DF5] sm:flex">
                        {(job.company_name || "M")[0]?.toUpperCase()}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSave(job.id)}
                        aria-label="Save position"
                        className="rounded-full border border-[#E7E7F1] p-2 text-[#717B9E] transition hover:border-[#275DF5] hover:bg-[#EEF4FF] hover:text-[#275DF5]"
                      >
                        <Bookmark className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Naukri Metadata Row */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#474D6A]">
                    <span className="inline-flex items-center gap-1.5">
                      <BriefcaseBusiness className="h-3.5 w-3.5 text-[#717B9E]" />
                      {typeof job.experience_min_months === "number"
                        ? job.experience_min_months === 0
                          ? "Fresher / Entry"
                          : `${job.experience_min_months}+ months exp`
                        : job.employment_type.replace("_", " ")}
                    </span>
                    {(job.salary_min || job.salary_max) && (
                      <span className="inline-flex items-center gap-1">
                        <IndianRupee className="h-3.5 w-3.5 text-[#717B9E]" />
                        {job.currency} {job.salary_min ?? "—"} – {job.salary_max ?? "—"}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#717B9E]" />
                      {job.city || job.country} ({job.work_mode})
                    </span>
                  </div>

                  {/* Truncated Summary */}
                  <p className="mt-2.5 line-clamp-1 text-xs text-[#474D6A]">
                    {job.description}
                  </p>

                  {/* Skills Tag Row */}
                  {job.required_skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {job.required_skills.slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full bg-[#F7F8FA] px-2.5 py-1 text-[11px] font-medium text-[#474D6A]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F1F6] pt-3 text-xs">
                    <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-[11px] font-bold uppercase text-[#275DF5]">
                      {job.employment_type.replace("_", " ")}
                    </span>
                    <div className="flex items-center gap-4">
                      <Link
                        href={`/ai?prompt=${encodeURIComponent(`Analyze my resume ATS fit for "${job.title}" (${job.slug || job.id}) and suggest improvements.`)}`}
                        className="inline-flex items-center gap-1 font-bold text-[#275DF5] hover:underline"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Fit
                      </Link>
                      <Link
                        href={`/jobs/${job.slug || job.id}`}
                        className="rounded-full bg-[#121224] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#275DF5]"
                      >
                        View &amp; Apply
                      </Link>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function JobsListPage(props: JobsListPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-64 animate-pulse rounded-2xl border border-[#E7E7F1] bg-white" />
        </div>
      }
    >
      <JobsPageInner {...props} />
    </Suspense>
  );
}
