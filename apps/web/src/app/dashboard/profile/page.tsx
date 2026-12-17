"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function StudentProfilePage() {
  const [p, setP] = useState<any>(null);
  useEffect(() => {
    apiFetch("/api/v1/profiles/me").then(setP).catch(() => undefined);
  }, []);

  return (
    <WorkspaceShell area="student" title="My Career Profile" subtitle="Structured academic, skills, and preference record.">
      {!p ? <LoadingBlock /> : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold">{p.full_name}</h2>
                <VerificationBadge status={p.email_verified ? "email_verified" : "not_verified"} />
                <VerificationBadge
                  status={
                    p.profile_verification?.student_verified
                      ? "student_verified"
                      : p.profile_verification?.status && p.profile_verification.status !== "unverified"
                      ? p.profile_verification.status
                      : "not_verified"
                  }
                />
              </div>
              <p className="mt-1 text-sm text-[var(--mastry-muted)]">{p.headline || "Add a career headline"}</p>
              <p className="text-xs text-[var(--mastry-muted)]">
                {p.college_name || "Add college"} · {p.degree || "Degree"} {p.branch || ""} · Class of {p.graduation_year || "—"} · CGPA {p.cgpa ?? "—"}
              </p>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                {p.email} {p.phone ? `· ${p.phone}` : ""} · Arrangement: {p.work_arrangement} · Visibility: {p.visibility}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/dashboard/verification" className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-bold hover:border-[#075BCC]">
                Student Verification
              </Link>
              <Link href="/dashboard/profile/edit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white">Edit Profile</Link>
            </div>
          </Card>

          {p.bio && (
            <Card>
              <h3 className="font-bold">Summary</h3>
              <p className="mt-2 text-sm text-[var(--mastry-muted)]">{p.bio}</p>
            </Card>
          )}

          <Card>
            <h3 className="font-bold">Skills ({p.skills?.length || 0})</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {(p.skills || []).map((s: string) => (
                <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">{s}</span>
              ))}
            </div>
          </Card>

          <Card className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold">Preferred Roles</h3>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                {(p.preferred_roles || []).join(", ") || "Not specified"}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold">Preferred Locations</h3>
              <p className="mt-1 text-xs text-[var(--mastry-muted)]">
                {(p.preferred_locations || []).join(", ") || "Not specified"}
              </p>
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
