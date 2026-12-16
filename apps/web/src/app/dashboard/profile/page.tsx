"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function StudentProfilePage() {
  const [p, setP] = useState<any>(null);
  useEffect(() => { apiFetch("/api/v1/profiles/me").then(setP).catch(() => undefined); }, []);

  return (
    <WorkspaceShell area="student" title="My Career Profile" subtitle="Structured academic, skills, and preference record.">
      {!p ? <LoadingBlock /> : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold">{p.full_name}</h2>
              <p className="text-sm text-[var(--mastry-muted)]">{p.headline || "Add a career headline"}</p>
              <p className="text-xs text-[var(--mastry-muted)]">{p.college_name} · {p.degree} {p.branch} · Class of {p.graduation_year || "—"} · CGPA {p.cgpa ?? "—"}</p>
            </div>
            <Link href="/dashboard/profile/edit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white">Edit Profile</Link>
          </Card>
          <Card>
            <h3 className="font-bold">Skills ({p.skills?.length || 0})</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {(p.skills || []).map((s: string) => (
                <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">{s}</span>
              ))}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
