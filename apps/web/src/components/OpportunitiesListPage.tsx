"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Compass,
  ExternalLink,
  MapPin,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import {
  apiFetch,
  isRecruiterAccount,
  type OpportunityApplicationItem,
  type OpportunityItem,
  type ResumeItem,
} from "@/lib/api";
import { useRealtimeTopics, useSupabaseTableChanges } from "@/lib/realtime";

export interface OpportunitiesListPageProps {
  defaultCategory?: string;
  pageHeading?: string;
  pageSubtitle?: string;
}

interface ProfilePrefill {
  full_name?: string;
  email?: string;
  phone?: string | null;
  college_name?: string | null;
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusPillTone(status: string): string {
  switch (status) {
    case "shortlisted":
    case "selected":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "rejected":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "under_review":
      return "border-indigo-200 bg-indigo-50 text-indigo-700";
    default:
      return "border-[#C7D7EE] bg-[#EEF4FF] text-[#275DF5]";
  }
}

function OpportunitiesPageInner({
  defaultCategory = "",
  pageHeading = "Internships, Fellowships & Hackathons",
  pageSubtitle = "Curated programs, fellowships, and competitions designed to complement verified employment opportunities.",
}: OpportunitiesListPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const initialKind = searchParams.get("category") || defaultCategory;

  const [items, setItems] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState(initialKind);

  // Map opportunity_id -> user's application
  const [appliedMap, setAppliedMap] = useState<Record<string, OpportunityApplicationItem>>({});
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [profilePrefill, setProfilePrefill] = useState<ProfilePrefill | null>(null);

  // Apply modal state
  const [selectedOpp, setSelectedOpp] = useState<OpportunityItem | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [collegeOrCompany, setCollegeOrCompany] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [resumeId, setResumeId] = useState("");
  const [motivation, setMotivation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchMyApplications = useCallback(async () => {
    if (!user) return;
    try {
      const list = await apiFetch<OpportunityApplicationItem[]>("/opportunities/me/applications");
      const map: Record<string, OpportunityApplicationItem> = {};
      for (const row of list || []) {
        map[row.opportunity_id] = row;
      }
      setAppliedMap(map);
    } catch {
      // ignore unauth or empty
    }
  }, [user]);

  useRealtimeTopics(
    user ? ["public:marketplace", `user:${user.id}`] : ["public:marketplace"],
    (msg) => {
      if (msg.event === "opportunity.published") {
        const qs = kind ? `?category=${encodeURIComponent(kind)}` : "";
        void apiFetch<OpportunityItem[] | { items: OpportunityItem[] }>(`/opportunities${qs}`, {
          skipAuth: true,
        })
          .then((res) => setItems(Array.isArray(res) ? res : res.items || []))
          .catch(() => {});
      } else if (
        msg.event === "opportunity.applied" ||
        msg.event === "opportunity.application_updated"
      ) {
        void fetchMyApplications();
      }
    }
  );

  useSupabaseTableChanges(["opportunities"], () => {
    const qs = kind ? `?category=${encodeURIComponent(kind)}` : "";
    void apiFetch<OpportunityItem[] | { items: OpportunityItem[] }>(`/opportunities${qs}`, {
      skipAuth: true,
    })
      .then((res) => setItems(Array.isArray(res) ? res : res.items || []))
      .catch(() => {});
  });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const qs = kind ? `?category=${encodeURIComponent(kind)}` : "";
        const res = await apiFetch<OpportunityItem[] | { items: OpportunityItem[] }>(
          `/opportunities${qs}`,
          { skipAuth: true }
        );
        if (active) setItems(Array.isArray(res) ? res : res.items || []);
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [kind]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function loadCandidateContext() {
      const [apps, prof, resList] = await Promise.all([
        apiFetch<OpportunityApplicationItem[]>("/opportunities/me/applications").catch(() => []),
        apiFetch<ProfilePrefill>("/profiles/me").catch(() => null),
        apiFetch<ResumeItem[]>("/resumes").catch(() => []),
      ]);
      if (!active) return;
      const map: Record<string, OpportunityApplicationItem> = {};
      for (const row of apps || []) {
        map[row.opportunity_id] = row;
      }
      setAppliedMap(map);
      if (prof) setProfilePrefill(prof);
      setResumes(resList || []);
    }
    void loadCandidateContext();
    return () => {
      active = false;
    };
  }, [user]);

  const activeAppliedMap = user ? appliedMap : {};

  function openApplyModal(op: OpportunityItem) {
    setNotice("");
    setModalError("");
    if (!user) {
      const nextUrl = kind ? `${pathname}?category=${encodeURIComponent(kind)}` : pathname;
      router.push(`/login?next=${encodeURIComponent(nextUrl || "/opportunities")}`);
      return;
    }
    setFullName(profilePrefill?.full_name || user.full_name || "");
    setEmail(profilePrefill?.email || user.email || "");
    setPhone(profilePrefill?.phone || user.phone || "");
    setCollegeOrCompany(profilePrefill?.college_name || "");
    setPortfolioUrl("");
    setMotivation("");
    const defaultResume = resumes.find((r) => r.is_default) || resumes[0];
    setResumeId(defaultResume?.id || "");
    setSelectedOpp(op);
  }

  async function submitApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOpp) return;
    setSubmitting(true);
    setModalError("");
    try {
      const created = await apiFetch<{
        id: string;
        opportunity_id: string;
        status: string;
        created_at?: string | null;
      }>(`/opportunities/${selectedOpp.id}/apply`, {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          college_or_company: collegeOrCompany.trim() || null,
          portfolio_url: portfolioUrl.trim() || null,
          resume_id: resumeId || null,
          motivation: motivation.trim() || null,
        }),
      });
      setAppliedMap((prev) => ({
        ...prev,
        [selectedOpp.id]: {
          id: created.id,
          opportunity_id: selectedOpp.id,
          title: selectedOpp.title,
          category: selectedOpp.category,
          organizer: selectedOpp.organizer,
          mode: selectedOpp.mode,
          status: created.status || "submitted",
          created_at: created.created_at || new Date().toISOString(),
        },
      }));
      setNotice(
        `Application submitted for "${selectedOpp.title}"! Confirmation sent and delivered to ${selectedOpp.organizer}.`
      );
      setSelectedOpp(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Could not submit your application.");
    } finally {
      setSubmitting(false);
    }
  }

  const isRecruiter = isRecruiterAccount(user);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#075BCC]">
            Career Development &amp; Programs
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-[#061A48]">{pageHeading}</h1>
          <p className="mt-1 text-sm text-[#5A6B8C]">{pageSubtitle}</p>
        </div>
        <select
          value={kind}
          onChange={(e) => {
            const val = e.target.value;
            setKind(val);
            router.replace(val ? `/opportunities?category=${encodeURIComponent(val)}` : "/opportunities", {
              scroll: false,
            });
          }}
          className="rounded-full border border-[#E7E7F1] bg-white px-5 py-2.5 text-sm font-semibold text-[#121224] shadow-xs outline-none focus:border-[#275DF5]"
        >
          <option value="">All Categories</option>
          <option value="internship">Internships</option>
          <option value="hackathon">Hackathons</option>
          <option value="fellowship">Fellowships</option>
          <option value="scholarship">Scholarships</option>
        </select>
      </div>

      {notice && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
          </span>
          <Link href="/dashboard/applications" className="font-bold text-emerald-900 underline">
            Track in My Applications →
          </Link>
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          [1, 2, 3].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white" />
          ))
        ) : items.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-[#C7D7EE] bg-white p-10 text-center">
            <Compass className="mx-auto h-8 w-8 text-[#075BCC]" />
            <p className="mt-3 text-base font-bold text-[#061A48]">
              No active programs available at this time
            </p>
            <p className="mt-1 text-xs text-[#5A6B8C]">
              Explore verified employment requisitions or engage MHAstry AI for a structured career preparation roadmap.
            </p>
            <Link
              href="/ai"
              className="mastry-ribbon-gradient mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              <Sparkles className="h-3.5 w-3.5" /> Launch MHAstry AI
            </Link>
          </div>
        ) : (
          items.map((op) => {
            const existing = activeAppliedMap[op.id];
            return (
              <div key={op.id} className="naukri-card flex flex-col justify-between rounded-2xl p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-bold uppercase text-[#075BCC]">
                      {op.category}
                    </span>
                    <span className="text-xs font-semibold capitalize text-[#5A6B8C]">{op.mode}</span>
                  </div>
                  <h2 className="mt-3 text-base font-extrabold text-[#061A48]">{op.title}</h2>
                  <p className="mt-1 text-xs font-semibold text-[#5A6B8C]">{op.organizer}</p>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#495A7A]">
                    {op.description}
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-[#F0F1F6] pt-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#474D6A]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#717B9E]" />
                      {op.location || "India / Online"}
                    </span>
                    {op.deadline_at && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#275DF5]" />
                        Due {new Date(op.deadline_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {existing ? (
                      <Link
                        href="/dashboard/applications"
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold ${statusPillTone(
                          existing.status
                        )}`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Applied · {formatStatusLabel(existing.status)}
                      </Link>
                    ) : isRecruiter ? (
                      <Link
                        href="/recruiter/opportunities"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7F1] bg-[#F7F8FA] px-4 py-1.5 text-xs font-bold text-[#474D6A] hover:border-[#275DF5] hover:text-[#275DF5]"
                      >
                        Manage in Employer Zone
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openApplyModal(op)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Apply Now
                      </button>
                    )}

                    {op.apply_url && (
                      <a
                        href={op.apply_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#474D6A] hover:text-[#275DF5] hover:underline"
                      >
                        External Site <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Native In-Platform Application Modal */}
      {selectedOpp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061A48]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="opp-apply-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E7E7F1] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#F0F1F6] pb-4">
              <div>
                <span className="rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#275DF5]">
                  {selectedOpp.category} Application
                </span>
                <h2 id="opp-apply-title" className="mt-1.5 text-lg font-extrabold text-[#121224]">
                  {selectedOpp.title}
                </h2>
                <p className="text-xs font-medium text-[#717B9E]">
                  Organizer: {selectedOpp.organizer} · {selectedOpp.mode}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close application modal"
                onClick={() => setSelectedOpp(null)}
                className="rounded-full p-1.5 text-[#717B9E] hover:bg-[#F7F8FA] hover:text-[#121224]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitApplication} className="mt-4 space-y-3.5">
              {modalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                  {modalError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">Full Name *</span>
                  <input
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">Email Address *</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">Phone Number</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">College / Organization</span>
                  <input
                    value={collegeOrCompany}
                    onChange={(e) => setCollegeOrCompany(e.target.value)}
                    placeholder="Institution or current company"
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">Portfolio / GitHub / Demo URL</span>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3.5 py-2 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[#474D6A]">Attach Resume (Optional)</span>
                  <select
                    value={resumeId}
                    onChange={(e) => setResumeId(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] px-3 py-2 text-xs font-semibold text-[#121224] outline-none focus:border-[#275DF5]"
                  >
                    <option value="">No resume attached</option>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.file_name})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#474D6A]">
                  Pitch / Statement of Interest
                </span>
                <textarea
                  rows={3}
                  value={motivation}
                  onChange={(e) => setMotivation(e.target.value)}
                  placeholder="Share why you are applying, relevant projects, team idea (for hackathons), or achievements."
                  className="w-full rounded-xl border border-[#E7E7F1] bg-[#F7F8FA] p-3 text-sm outline-none focus:border-[#275DF5] focus:bg-white"
                />
              </label>

              <p className="rounded-xl bg-[#F7F8FA] px-3.5 py-2 text-[11px] text-[#717B9E]">
                Your application is delivered directly to the organizer ({selectedOpp.organizer}) who posted this program. You will receive an instant confirmation email and status updates in your Candidate Hub.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedOpp(null)}
                  className="rounded-full border border-[#E7E7F1] px-5 py-2 text-xs font-bold text-[#474D6A] hover:bg-[#F7F8FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#275DF5] px-6 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E4AD4] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? "Submitting…" : "Submit Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OpportunitiesListPage(props: OpportunitiesListPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-48 animate-pulse rounded-2xl border border-[#DCE6F5] bg-white" />
        </div>
      }
    >
      <OpportunitiesPageInner {...props} />
    </Suspense>
  );
}
