"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampusStudentDetail {
  id: string;
  status: string;
  consent_granted: boolean;
  email: string;
  full_name: string;
  notice?: string;
  student_roll?: string | null;
  degree?: string | null;
  branch?: string | null;
  graduation_year?: number | null;
  cgpa?: number | null;
  skills?: string[];
}

export default function CampusStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [student, setStudent] = useState<CampusStudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    apiFetch<CampusStudentDetail>(`/campus/students/${id}`)
      .then(setStudent)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load student record."))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <WorkspaceShell
      area="campus"
      title={student ? student.full_name : "Student Record"}
      subtitle="Privacy-respecting institutional placement profile"
    >
      <div className="mb-4">
        <Link href="/campus/students" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Student Directory
        </Link>
      </div>
      {error && <div className="mb-4 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{error}</div>}
      {loading ? (
        <LoadingBlock label="Checking consent & loading record..." />
      ) : !student ? null : (
        <Card className="max-w-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">{student.full_name}</h2>
              <p className="text-sm text-[var(--mastry-muted)]">{student.email}</p>
            </div>
            <StatusBadge status={student.consent_granted ? "accepted" : student.status} />
          </div>

          {!student.consent_granted ? (
            <div className="rounded-xl border border-[#C47A13]/40 bg-[#C47A13]/10 p-4 text-sm text-[#C47A13]">
              {student.notice}
            </div>
          ) : (
            <>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-[var(--mastry-muted)]">Roll Number:</span>{" "}
                  <span className="font-semibold">{student.student_roll || "Not provided"}</span>
                </div>
                <div>
                  <span className="text-[var(--mastry-muted)]">Degree & Branch:</span>{" "}
                  <span className="font-semibold">
                    {student.degree || "-"} {student.branch || ""}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--mastry-muted)]">Graduation Year:</span>{" "}
                  <span className="font-semibold">{student.graduation_year || "-"}</span>
                </div>
                <div>
                  <span className="text-[var(--mastry-muted)]">CGPA:</span>{" "}
                  <span className="font-semibold">{student.cgpa ?? "-"}</span>
                </div>
              </div>
              {student.skills && student.skills.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase text-[var(--mastry-muted)]">Declared Skills</p>
                  <div className="flex flex-wrap gap-2">
                    {student.skills.map((s) => (
                      <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <p className="rounded-xl bg-[var(--mastry-bg)] p-3 text-xs text-[var(--mastry-muted)]">
                Private external applications and personal resume drafts remain student-controlled by default.
              </p>
            </>
          )}
        </Card>
      )}
    </WorkspaceShell>
  );
}
