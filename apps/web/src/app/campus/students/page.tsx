"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CampusStudentRow {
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

export default function CampusStudentsPage() {
  const [rows, setRows] = useState<CampusStudentRow[]>([]);
  const [email, setEmail] = useState("");
  const [roll, setRoll] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<CampusStudentRow[]>("/campus/students");
      setRows(data);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load student directory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/campus/students/invite?email=${encodeURIComponent(email)}&student_roll=${encodeURIComponent(roll)}`, {
        method: "POST",
      });
      setMsg("Invitation sent. Academic details remain private until the student grants consent.");
      setEmail("");
      setRoll("");
      await load();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to invite student.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title="Institutional Student Directory"
      subtitle="Only students who grant explicit placement consent reveal their academic details."
    >
      {msg && <div className="mb-4 rounded-xl bg-[#138A62]/10 p-3 text-sm text-[#138A62]">{msg}</div>}
      {err && <div className="mb-4 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{err}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-base font-bold">Student Roster ({rows.length})</h2>
          {loading ? (
            <LoadingBlock label="Fetching roster..." />
          ) : (
            <div className="space-y-3">
              {rows.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--mastry-border)] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Link href={`/campus/students/${s.id}`} className="text-sm font-bold hover:text-[#075BCC]">
                        {s.full_name}
                      </Link>
                      <StatusBadge status={s.consent_granted ? "accepted" : s.status} />
                    </div>
                    <p className="text-xs text-[var(--mastry-muted)]">
                      {s.email} {s.degree ? `• ${s.degree} ${s.branch || ""} • CGPA ${s.cgpa ?? "-"}` : ""}
                    </p>
                  </div>
                  <Link
                    href={`/campus/students/${s.id}`}
                    className="rounded-xl border border-[var(--mastry-border)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Inspect Record
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-base font-bold">Invite Enrolled Student</h2>
          <form onSubmit={(e) => void invite(e)} className="mt-3 space-y-3">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Student MAstry email"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              value={roll}
              onChange={(e) => setRoll(e.target.value)}
              placeholder="University Roll Number (optional)"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2 text-xs font-semibold text-white">
              Send Consent Invitation
            </button>
          </form>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
