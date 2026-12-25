"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Bookmark,
  BriefcaseBusiness,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import { apiFetch, type JobItem } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import { useRealtimeTopics, useSupabaseTableChanges } from "@/lib/realtime";

export default function JobsPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [mode, setMode] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  const fetchJobs = useCallback(async (qVal: string, cityVal: string, modeVal: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      if (cityVal.trim()) params.set("city", cityVal.trim());
      if (modeVal) params.set("work_mode", modeVal);
      const data = await apiFetch<{ items: JobItem[] }>(`/jobs?${params.toString()}`, {
        skipAuth: true,
      });
      setJobs(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load jobs.");
    } finally {
      setLoading(false);
    }
  }, []);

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
      try {
        const data = await apiFetch<{ items: JobItem[] }>("/jobs", { skipAuth: true });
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
  }, []);

  async function handleSave(jobId: string) {
    if (!user) {
      setSavedNotice("Sign in as a student to save jobs.");
      return;
    }
    try {
      const res = await apiFetch<{ saved: boolean; job_id: string }>(`/saved-jobs/${jobId}`, { method: "POST" });
      setSavedNotice(res.saved ? "Job saved to your Student Hub." : "Job removed from saved jobs.");
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : "Could not save job.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#075BCC]">
            Verified Job Board
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-[#061A48]">
            Discover Admin-Verified Roles
          </h1>
          <p className="mt-1 text-sm text-[#5A6B8C]">
            Every company and role is verified before publishing. Ask MAstry AI to match your resume to any opening.
          </p>
        </div>
        <Link
          href="/ai?agent=job-matching&prompt=Match%20my%20resume%20to%20the%20best%20verified%20jobs%20currently%20open"
          className="mastry-ribbon-gradient inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
        >
          <Sparkles className="h-4 w-4" />
          Match Me with MAstry AI
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchJobs(query, city, mode);
        }}
        className="mt-6 grid gap-3 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-xs sm:grid-cols-12"
      >
        <div className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#5A6B8C]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Role, skill, or company..."
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-9 pr-3 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
          />
        </div>
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="City (e.g. Bengaluru)"
          className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC] sm:col-span-3"
        />
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC] sm:col-span-2"
        >
          <option value="">All modes</option>
          <option value="onsite">Onsite</option>
          <option value="hybrid">Hybrid</option>
          <option value="remote">Remote</option>
        </select>
        <button
          type="submit"
          className="rounded-xl bg-[#061A48] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#075BCC] sm:col-span-2"
        >
          Search
        </button>
      </form>

      {savedNotice && (
        <div className="mt-4 rounded-xl border border-[#079BEA]/30 bg-[#EFF7FF] px-4 py-2.5 text-xs font-semibold text-[#061A48]">
          {savedNotice}
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          [1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white p-5"
            />
          ))
        ) : jobs.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-10 text-center">
            <BriefcaseBusiness className="mx-auto h-8 w-8 text-[#075BCC]" />
            <p className="mt-3 text-base font-bold text-[#061A48]">No verified jobs match your filters</p>
            <p className="mt-1 text-xs text-[#5A6B8C]">
              Try clearing filters or ask MAstry AI to help prepare your resume for upcoming openings.
            </p>
            {(query || city || mode) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCity("");
                  setMode("");
                  void fetchJobs("", "", "");
                }}
                className="mt-4 inline-flex items-center rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2 text-xs font-bold text-[#061A48] hover:border-[#075BCC] hover:text-[#075BCC]"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          jobs.map((job) => (
            <div
              key={job.id}
              className="flex flex-col justify-between rounded-2xl border border-[#DCE6F5] bg-white p-5 shadow-xs transition hover:border-[#075BCC]/40"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5A6B8C]">
                      <span>{job.company_name}</span>
                      {job.company_verified && (
                        <BadgeCheck className="h-3.5 w-3.5 text-[#079BEA]" />
                      )}
                    </div>
                    <Link
                      href={`/jobs/${job.slug || job.id}`}
                      className="mt-1 block text-lg font-extrabold text-[#061A48] hover:text-[#075BCC]"
                    >
                      {job.title}
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSave(job.id)}
                    aria-label="Save job"
                    className="rounded-xl border border-[#DCE6F5] p-2 text-[#5A6B8C] hover:bg-[#EFF7FF] hover:text-[#075BCC]"
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#495A7A]">
                  {job.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {job.required_skills.slice(0, 4).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-semibold text-[#075BCC]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF3FB] pt-3 text-xs">
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-[#5A6B8C]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#079BEA]" />
                  <span className="truncate">{job.city || job.country} · {job.work_mode}</span>
                </span>
                <div className="flex shrink-0 items-center gap-3">
                  <Link
                    href={`/ai?prompt=${encodeURIComponent(`Analyze my resume ATS fit for "${job.title}" (${job.slug || job.id}) and suggest improvements.`)}`}
                    className="inline-flex items-center gap-1 font-bold text-[#079BEA] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Fit
                  </Link>
                  <Link
                    href={`/jobs/${job.slug || job.id}`}
                    className="font-bold text-[#061A48] hover:text-[#075BCC]"
                  >
                    View &amp; Apply →
                  </Link>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
