"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileBarChart2,
  GraduationCap,
  Megaphone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import {
  Card,
  EmptyState,
  LoadingBlock,
  RoleHeroBanner,
  StatusBadge,
} from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampusDashboardData {
  institution: { id: string; name: string; city: string | null; verification_status?: string };
  pending_verification?: boolean;
  total_campaigns: number;
  open_campaigns: number;
  linked_students: number;
  pending_invitations: number;
  announcements: Array<{ id: string; title: string; body: string; created_at: string }>;
}

interface CampusStudentItem {
  id: string;
  email: string;
  full_name: string;
  status: string;
  consent_granted: boolean;
  degree: string | null;
  branch: string | null;
  graduation_year: number | null;
  cgpa: number | null;
}

export default function CampusDashboardPage() {
  const [data, setData] = useState<CampusDashboardData | null>(null);
  const [students, setStudents] = useState<CampusStudentItem[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [res, roster] = await Promise.all([
        apiFetch<CampusDashboardData>("/campus/dashboard"),
        apiFetch<CampusStudentItem[]>("/campus/students").catch(() => []),
      ]);
      setData(res);
      setStudents(roster || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load campus dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiFetch(`/campus/announcements?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, {
        method: "POST",
      });
      setTitle("");
      setBody("");
      setNotice("Campus notice broadcast successfully.");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to publish announcement.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title={data ? data.institution.name : "Campus Placement Hub"}
      subtitle="Consent-verified student directory, placement drives, and campus announcements."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-3 text-xs font-semibold text-[#138A62]">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Loading institution workspace..." />
      ) : !data ? null : (
        <div className="space-y-6">
          {(data.pending_verification || (data.institution.verification_status && data.institution.verification_status !== "verified")) && (
            <Card className="border-[#C47A13]/40 bg-[#C47A13]/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-[#C47A13]">
                    Institution verification status: {data.institution.verification_status || "pending"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                    MAstry administrators review institutional credentials before enabling student invitations, placement drives, and announcements.
                  </p>
                </div>
                <Link href="/campus/settings" className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white">
                  Institution Verification
                </Link>
              </div>
            </Card>
          )}

          {/* Campus Copilot Hero Banner */}
          <RoleHeroBanner
            eyebrow="MAstry Campus"
            title={`${data.institution.name} Placement Cell`}
            description="Coordinate student consent, publish campus placement drives, broadcast notices, and track readiness analytics under DPDP safeguards."
            primaryCta={{ label: "Manage Placement Drives", href: "/campus/placements" }}
            secondaryCta={{ label: "Student Directory", href: "/campus/students" }}
            badgeIcon={<GraduationCap size={38} strokeWidth={1.8} />}
            badgeLabel="CAMPUS"
            quickActions={[
              { label: "Students", href: "/campus/students", icon: <Users size={14} /> },
              { label: "Opportunities", href: "/campus/opportunities", icon: <BriefcaseBusiness size={14} /> },
              { label: "Drives", href: "/campus/placements", icon: <ClipboardList size={14} /> },
              { label: "Reports", href: "/campus/reports", icon: <FileBarChart2 size={14} /> },
            ]}
          />

          {/* 4 Icon KPI Tiles */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/campus/students" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#138A62]/12 text-[#138A62]">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.linked_students}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Consented Students</div>
                </div>
              </Card>
            </Link>

            <Link href="/campus/students" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6E5] text-[#C47A13]">
                  <Clock size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.pending_invitations}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Pending Consent</div>
                </div>
              </Card>
            </Link>

            <Link href="/campus/placements" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF8FF] text-[#0056C8]">
                  <BriefcaseBusiness size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.open_campaigns}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Open Campaigns</div>
                </div>
              </Card>
            </Link>

            <Link href="/campus/reports" className="block">
              <Card className="flex items-center gap-4 transition hover:border-[#0056C8]">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3EFFE] text-[#6D28D9]">
                  <GraduationCap size={22} />
                </div>
                <div>
                  <div className="tabular-nums text-2xl font-extrabold">{data.total_campaigns}</div>
                  <div className="text-xs font-semibold text-[var(--mastry-muted)]">Total Campaigns</div>
                </div>
              </Card>
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-extrabold">
                    <Megaphone size={17} className="text-[#0056C8]" /> Campus Placement Announcements
                  </h2>
                  <Link href="/campus/placements" className="text-xs font-bold text-[#0056C8] hover:underline">
                    Manage Drives →
                  </Link>
                </div>
                {data.announcements.length === 0 ? (
                  <p className="text-sm text-[var(--mastry-muted)]">No campus announcements published yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.announcements.map((a) => (
                      <div key={a.id} className="rounded-2xl border border-[var(--mastry-border)] p-3.5">
                        <div className="flex justify-between gap-2">
                          <h3 className="text-sm font-extrabold">{a.title}</h3>
                          <span className="text-xs text-[var(--mastry-muted)]">
                            {new Date(a.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[var(--mastry-muted)]">{a.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold">Student Directory Snapshot</h2>
                  <Link href="/campus/students" className="text-xs font-bold text-[#0056C8] hover:underline">
                    View All Students →
                  </Link>
                </div>
                {students.length === 0 ? (
                  <EmptyState
                    title="No linked students yet"
                    description="Invite enrolled students so they can grant consent and participate in campus drives."
                    action={
                      <Link href="/campus/students" className="rounded-xl bg-[#0056C8] px-4 py-2 text-xs font-bold text-white">
                        Invite Students
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {students.slice(0, 5).map((st) => (
                      <div
                        key={st.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mastry-border)] p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] text-xs font-extrabold text-[#0056C8]">
                            {(st.full_name || "S")[0].toUpperCase()}
                          </div>
                          <div>
                            <div className="text-sm font-bold">{st.full_name}</div>
                            <div className="text-xs text-[var(--mastry-muted)]">
                              {st.consent_granted
                                ? `${st.degree || "Degree"} · ${st.branch || "Branch"}${st.graduation_year ? ` · ${st.graduation_year}` : ""}`
                                : st.email}
                            </div>
                          </div>
                        </div>
                        <StatusBadge status={st.consent_granted ? "verified" : st.status} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <div className="space-y-4">
              <Card>
                <h2 className="text-base font-extrabold">Publish Announcement</h2>
                <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                  Notify consented campus students about upcoming drives or prep workshops.
                </p>
                <form onSubmit={(e) => void postAnnouncement(e)} className="mt-3 space-y-3">
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Drive update or seminar notice"
                    className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm outline-none focus:border-[#0056C8]"
                  />
                  <textarea
                    required
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Eligibility details, schedule, and instructions..."
                    className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm outline-none focus:border-[#0056C8]"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#0056C8] py-2.5 text-xs font-extrabold text-white transition hover:bg-[#031B4E]"
                  >
                    Broadcast Notice
                  </button>
                </form>
              </Card>

              <Card className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  <ShieldCheck size={16} className="text-[#138A62]" /> DPDP Consent Protection
                </div>
                <p className="text-xs text-[var(--mastry-muted)]">
                  Students&apos; academic records, private resumes, and direct applications remain protected until explicit student consent is granted.
                </p>
              </Card>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
