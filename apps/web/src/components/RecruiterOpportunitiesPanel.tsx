"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  Send,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { API_V1, apiFetch, getStoredToken } from "@/lib/api";
import { useRealtimeTopics } from "@/lib/realtime";

export interface RecruiterOpportunityRow {
  id: string;
  title: string;
  slug: string;
  category: "internship" | "hackathon" | "fellowship" | "scholarship";
  organizer: string;
  mode: "online" | "offline" | "hybrid";
  location?: string | null;
  deadline_at?: string | null;
  description: string;
  apply_url?: string | null;
  published: boolean;
  applicants_count?: number;
  created_at?: string | null;
}

interface OpportunityApplicantRow {
  id: string;
  opportunity_id: string;
  opportunity_title: string;
  opportunity_category: string;
  user_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  college_or_company?: string | null;
  portfolio_url?: string | null;
  motivation?: string | null;
  resume_id?: string | null;
  resume_file_name?: string | null;
  status: string;
  recruiter_note?: string | null;
  created_at?: string | null;
}

const APP_STAGES = [
  { value: "under_review", label: "Under Review" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "selected", label: "Selected" },
  { value: "rejected", label: "Rejected" },
];

const CATEGORIES = [
  { value: "hackathon", label: "Hackathon", icon: Trophy, route: "/opportunities/hackathons", tone: "bg-[#FFF0F3] text-[#D6336C]" },
  { value: "scholarship", label: "Scholarship", icon: Award, route: "/opportunities/scholarships", tone: "bg-[#FDF6E3] text-[#9A6F00]" },
  { value: "fellowship", label: "Fellowship", icon: Award, route: "/opportunities/fellowships", tone: "bg-[#EEF4FF] text-[#275DF5]" },
  { value: "internship", label: "Internship", icon: GraduationCap, route: "/opportunities/internships", tone: "bg-[#F5F0FF] text-[#6B46C1]" },
] as const;

export function RecruiterOpportunitiesPanel({
  organizationId,
  organizationName,
  onNotice,
  onError,
}: {
  organizationId?: string;
  organizationName?: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const searchParams = useSearchParams();
  const preset = searchParams.get("category");
  const initialCat =
    preset && ["hackathon", "scholarship", "fellowship", "internship"].includes(preset)
      ? (preset as RecruiterOpportunityRow["category"])
      : "hackathon";

  const [items, setItems] = useState<RecruiterOpportunityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Applicant review panel state
  const [expandedOppId, setExpandedOppId] = useState<string | null>(null);
  const [applicantsByOpp, setApplicantsByOpp] = useState<Record<string, OpportunityApplicantRow[]>>({});
  const [loadingApplicantsFor, setLoadingApplicantsFor] = useState<string | null>(null);
  const [stageDraft, setStageDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [savingAppId, setSavingAppId] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<RecruiterOpportunityRow["category"] | null>(null);
  const category = selectedCategory ?? initialCat;
  const [title, setTitle] = useState("");
  const [organizer, setOrganizer] = useState("");
  const effectiveOrganizer = organizer || organizationName || "";
  const [mode, setMode] = useState<"online" | "offline" | "hybrid">("online");
  const [location, setLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [applyUrl, setApplyUrl] = useState("");
  const [description, setDescription] = useState("");
  const [published, setPublished] = useState(true);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<RecruiterOpportunityRow[]>("/recruiter/opportunities");
      setItems(list || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not load published programs.");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  const loadApplicantsFor = useCallback(
    async (oppId: string) => {
      setLoadingApplicantsFor(oppId);
      try {
        const rows = await apiFetch<OpportunityApplicantRow[]>(
          `/recruiter/opportunities/${oppId}/applicants`
        );
        setApplicantsByOpp((prev) => ({ ...prev, [oppId]: rows || [] }));
        setStageDraft((prev) => {
          const next = { ...prev };
          for (const r of rows || []) {
            if (!next[r.id]) {
              next[r.id] = r.status === "submitted" ? "shortlisted" : r.status;
            }
          }
          return next;
        });
        setNoteDraft((prev) => {
          const next = { ...prev };
          for (const r of rows || []) {
            if (next[r.id] === undefined) {
              next[r.id] = r.recruiter_note || "";
            }
          }
          return next;
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : "Could not load applicants for this program.");
      } finally {
        setLoadingApplicantsFor(null);
      }
    },
    [onError]
  );

  const onErrorRef = React.useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const list = await apiFetch<RecruiterOpportunityRow[]>("/recruiter/opportunities");
        if (active) setItems(list || []);
      } catch (err) {
        if (active)
          onErrorRef.current(
            err instanceof Error ? err.message : "Could not load published programs."
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  useRealtimeTopics(organizationId ? [`org:${organizationId}`] : [], (msg) => {
    if (msg.event === "opportunity.applicant_received") {
      const oppId = String(msg.payload?.opportunity_id || "");
      const cand = String(msg.payload?.candidate_name || "A candidate");
      const titleLabel = String(msg.payload?.opportunity_title || "your program");
      onNotice(`${cand} just applied to "${titleLabel}"!`);
      void loadOpportunities();
      if (oppId && expandedOppId === oppId) {
        void loadApplicantsFor(oppId);
      }
    }
  });

  async function toggleApplicants(oppId: string) {
    if (expandedOppId === oppId) {
      setExpandedOppId(null);
      return;
    }
    setExpandedOppId(oppId);
    await loadApplicantsFor(oppId);
  }

  async function updateApplicantStage(oppId: string, app: OpportunityApplicantRow) {
    setSavingAppId(app.id);
    try {
      const status = stageDraft[app.id] || "under_review";
      const note = (noteDraft[app.id] || "").trim();
      await apiFetch(`/recruiter/opportunity-applications/${app.id}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: note || null }),
      });
      onNotice(`Updated ${app.full_name} to ${status.replace("_", " ")} and notified candidate.`);
      await loadApplicantsFor(oppId);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update applicant stage.");
    } finally {
      setSavingAppId(null);
    }
  }

  async function downloadResume(appId: string, fileName: string) {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_V1}/recruiter/opportunity-applications/${appId}/resume/download`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Could not fetch resume (${res.status})`);
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not download resume.");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    onError("");
    onNotice("");
    try {
      const isoDeadline = deadline ? new Date(`${deadline}T23:59:00Z`).toISOString() : null;
      await apiFetch<RecruiterOpportunityRow>("/recruiter/opportunities", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          category,
          organizer: effectiveOrganizer.trim() || "Organization",
          mode,
          location: location.trim() || null,
          deadline_at: isoDeadline,
          apply_url: applyUrl.trim() || null,
          description: description.trim(),
          published,
        }),
      });
      setTitle("");
      setLocation("");
      setDeadline("");
      setApplyUrl("");
      setDescription("");
      onNotice(
        published
          ? `${category.charAt(0).toUpperCase() + category.slice(1)} published live on the Opportunities portal.`
          : "Program saved as draft."
      );
      await loadOpportunities();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not publish program.");
    } finally {
      setSubmitting(false);
    }
  }

  async function togglePublish(row: RecruiterOpportunityRow) {
    onError("");
    try {
      await apiFetch(`/recruiter/opportunities/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ published: !row.published }),
      });
      onNotice(row.published ? "Program moved to draft." : "Program published live.");
      await loadOpportunities();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update status.");
    }
  }

  async function handleDelete(row: RecruiterOpportunityRow) {
    onError("");
    try {
      await apiFetch(`/recruiter/opportunities/${row.id}`, { method: "DELETE" });
      if (expandedOppId === row.id) setExpandedOppId(null);
      onNotice("Program removed.");
      await loadOpportunities();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not delete program.");
    }
  }

  const publicRoute = (cat: string) =>
    CATEGORIES.find((c) => c.value === cat)?.route || "/opportunities";

  return (
    <div className="space-y-5">
      {/* Publish Form Card */}
      <form onSubmit={handleCreate} className="space-y-5 rounded-2xl border border-[#E7E7F1] bg-white p-6">
        <div className="border-b border-[#F0F1F6] pb-4">
          <h2 className="text-base font-extrabold text-[#121224]">
            Publish Hackathon, Scholarship, Fellowship, or Internship
          </h2>
          <p className="mt-1 text-xs text-[#474D6A]">
            Published programs appear immediately on the corresponding Opportunities page with native in-platform applications routed straight to you.
          </p>
        </div>

        {/* Category Pills */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#474D6A]">
            Program Category
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setSelectedCategory(c.value)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition ${
                    active
                      ? "border-[#275DF5] bg-[#275DF5] text-white shadow-xs"
                      : "border-[#E7E7F1] bg-[#F7F8FA] text-[#474D6A] hover:border-[#275DF5]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Program Title (e.g. National AI Innovation Hackathon 2026)"
            className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
          />
          <input
            required
            value={effectiveOrganizer}
            onChange={(e) => setOrganizer(e.target.value)}
            placeholder="Organizer / Institution Name"
            className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "online" | "offline" | "hybrid")}
            className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-2.5 text-xs font-semibold text-[#121224] outline-none focus:border-[#275DF5]"
          >
            <option value="online">Online</option>
            <option value="hybrid">Hybrid</option>
            <option value="offline">Offline / In-Person</option>
          </select>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (e.g. Pan-India / Bengaluru)"
            className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2.5 text-xs outline-none focus:border-[#275DF5] focus:bg-white"
          />
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            aria-label="Application Deadline"
            className="rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2.5 text-xs outline-none focus:border-[#275DF5] focus:bg-white"
          />
        </div>

        <input
          type="url"
          value={applyUrl}
          onChange={(e) => setApplyUrl(e.target.value)}
          placeholder="Optional External Info / Registration URL (https://...)"
          className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-2.5 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
        />

        <textarea
          required
          minLength={15}
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Eligibility, tracks, timeline, awards/stipend, and application instructions (minimum 15 characters)"
          className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] p-4 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#474D6A]">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 accent-[#275DF5]"
            />
            Publish immediately to the public Opportunities portal
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-7 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4] disabled:opacity-60"
          >
            <PlusCircle className="h-4 w-4" />
            {submitting ? "Publishing…" : published ? "Publish Program" : "Save Draft"}
          </button>
        </div>
      </form>

      {/* Organization Published Programs & Applicants Review */}
      <div className="rounded-2xl border border-[#E7E7F1] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-[#F0F1F6] pb-3.5">
          <h3 className="text-base font-extrabold text-[#121224]">
            Your Published Programs ({items.length})
          </h3>
          <Link
            href="/opportunities"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#275DF5] hover:underline"
          >
            View Portal <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-24 animate-pulse rounded-xl bg-[#F7F8FA]" />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#717B9E]">
            No hackathons, scholarships, fellowships, or internships published yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#F0F1F6]">
            {items.map((row) => {
              const catMeta = CATEGORIES.find((c) => c.value === row.category);
              const isExpanded = expandedOppId === row.id;
              const oppApps = applicantsByOpp[row.id] || [];
              const appCount = row.applicants_count ?? oppApps.length;

              return (
                <div key={row.id} className="py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            catMeta?.tone || "bg-[#EEF4FF] text-[#275DF5]"
                          }`}
                        >
                          {row.category}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            row.published
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {row.published ? "Published" : "Draft"}
                        </span>
                      </div>
                      <p className="truncate text-sm font-extrabold text-[#121224]">{row.title}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#717B9E]">
                        <span>{row.organizer}</span>
                        <span className="inline-flex items-center gap-1 capitalize">
                          <MapPin className="h-3 w-3" /> {row.location || row.mode}
                        </span>
                        {row.deadline_at && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> Due{" "}
                            {new Date(row.deadline_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleApplicants(row.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          isExpanded
                            ? "bg-[#275DF5] text-white"
                            : "border border-[#275DF5]/40 bg-[#EEF4FF] text-[#275DF5] hover:bg-[#DCE8FF]"
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Applicants ({appCount})
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void togglePublish(row)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E7E7F1] bg-white px-3 py-1.5 text-xs font-bold text-[#121224] hover:border-[#275DF5]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#275DF5]" />
                        {row.published ? "Unpublish" : "Publish"}
                      </button>
                      {row.published && (
                        <Link
                          href={publicRoute(row.category)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] px-3 py-1.5 text-xs font-bold text-[#121224] hover:bg-[#EEF4FF] hover:text-[#275DF5]"
                        >
                          View Live <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(row)}
                        aria-label="Delete program"
                        className="rounded-full border border-[#E7E7F1] p-1.5 text-[#717B9E] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expandable Applicants Review Panel */}
                  {isExpanded && (
                    <div className="mt-4 rounded-2xl border border-[#DCE6F5] bg-[#F7F8FA] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[#061A48]">
                          Candidate Applications for {row.title}
                        </p>
                        <span className="text-[11px] font-semibold text-[#717B9E]">
                          {oppApps.length} total
                        </span>
                      </div>

                      {loadingApplicantsFor === row.id ? (
                        <div className="h-20 animate-pulse rounded-xl bg-white" />
                      ) : oppApps.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#C7D7EE] bg-white p-6 text-center text-xs text-[#717B9E]">
                          No candidates have applied to this {row.category} yet.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {oppApps.map((app) => (
                            <div
                              key={app.id}
                              className="rounded-xl border border-[#E7E7F1] bg-white p-4 space-y-3"
                            >
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-extrabold text-[#121224]">
                                      {app.full_name}
                                    </p>
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                        app.status === "shortlisted" || app.status === "selected"
                                          ? "bg-emerald-50 text-emerald-700"
                                          : app.status === "rejected"
                                            ? "bg-rose-50 text-rose-700"
                                            : "bg-[#EEF4FF] text-[#275DF5]"
                                      }`}
                                    >
                                      {app.status.replace("_", " ")}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#474D6A]">
                                    <span className="inline-flex items-center gap-1">
                                      <Mail className="h-3.5 w-3.5 text-[#275DF5]" /> {app.email}
                                    </span>
                                    {app.phone && (
                                      <span className="inline-flex items-center gap-1">
                                        <Phone className="h-3.5 w-3.5 text-[#079BEA]" /> {app.phone}
                                      </span>
                                    )}
                                    {app.college_or_company && (
                                      <span className="font-semibold text-[#121224]">
                                        {app.college_or_company}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {app.portfolio_url && (
                                    <a
                                      href={app.portfolio_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 rounded-full border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-1 text-[11px] font-bold text-[#275DF5] hover:border-[#275DF5]"
                                    >
                                      Portfolio <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                  {app.resume_id && app.resume_file_name && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void downloadResume(app.id, app.resume_file_name || "resume.pdf")
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-[#E7E7F1] bg-white px-3 py-1 text-[11px] font-bold text-[#121224] hover:border-[#275DF5]"
                                    >
                                      <Download className="h-3 w-3 text-[#275DF5]" />
                                      {app.resume_file_name}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {app.motivation && (
                                <div className="rounded-lg bg-[#F7F8FA] px-3 py-2 text-xs leading-relaxed text-[#334155]">
                                  <span className="font-bold text-[#121224]">Pitch / Interest: </span>
                                  {app.motivation}
                                </div>
                              )}

                              <div className="grid gap-2 border-t border-[#F0F1F6] pt-3 sm:grid-cols-12">
                                <select
                                  value={stageDraft[app.id] || app.status}
                                  onChange={(e) =>
                                    setStageDraft((prev) => ({
                                      ...prev,
                                      [app.id]: e.target.value,
                                    }))
                                  }
                                  className="sm:col-span-3 rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-2 text-xs font-bold text-[#121224] outline-none focus:border-[#275DF5]"
                                >
                                  {APP_STAGES.map((st) => (
                                    <option key={st.value} value={st.value}>
                                      {st.label}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={noteDraft[app.id] ?? ""}
                                  onChange={(e) =>
                                    setNoteDraft((prev) => ({
                                      ...prev,
                                      [app.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional reply note sent to candidate…"
                                  className="sm:col-span-6 rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-2 text-xs outline-none focus:border-[#275DF5] focus:bg-white"
                                />
                                <button
                                  type="button"
                                  disabled={savingAppId === app.id}
                                  onClick={() => void updateApplicantStage(row.id, app)}
                                  className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#275DF5] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1E4AD4] disabled:opacity-60"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  {savingAppId === app.id ? "Sending…" : "Update & Notify"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
