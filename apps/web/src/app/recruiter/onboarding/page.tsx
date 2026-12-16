"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CompanyInfo {
  id: string;
  name: string;
  legal_name: string;
  website: string | null;
  official_email: string;
  industry: string | null;
  city: string | null;
  state: string | null;
  description: string | null;
  verification_status: string;
}

export default function RecruiterOnboardingPage() {
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [regRef, setRegRef] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    apiFetch<CompanyInfo>("/recruiter/company")
      .then(setCompany)
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : "Could not load company."))
      .finally(() => setLoading(false));
  }, []);

  async function submitVerification(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiFetch("/recruiter/company/verification", {
        method: "POST",
        body: JSON.stringify({ registration_ref: regRef, document_notes: notes }),
      });
      setMsg("Verification dossier submitted for MAstry admin review.");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Submission failed.");
    }
  }

  return (
    <WorkspaceShell
      area="recruiter"
      title="Recruiter Onboarding & Employer Verification"
      subtitle="Verified company status is reviewed and approved by MAstry administrators before publishing jobs."
    >
      {loading ? (
        <LoadingBlock label="Checking verification checklist..." />
      ) : !company ? (
        <Card>
          <p className="text-sm text-[#D34E5B]">{err || "No company organization linked to this user."}</p>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{company.name}</h2>
              <StatusBadge status={company.verification_status} />
            </div>
            <p className="text-sm text-[var(--mastry-muted)]">Official Email: {company.official_email}</p>
            <p className="text-sm text-[var(--mastry-muted)]">Website: {company.website || "Add website in Company profile"}</p>
            <div className="rounded-xl bg-[#EFF8FF] p-3 text-xs text-[#071B4B]">
              Verified employer badges are never auto-granted on signup. Submit your CIN/LLPIN/GSTIN registration reference below.
            </div>
            <Link href="/recruiter/company" className="inline-block text-xs font-semibold text-[#075BCC] underline">
              Edit Company Details →
            </Link>
          </Card>

          <Card>
            <h2 className="text-base font-bold">Submit Verification Proof</h2>
            {msg && <p className="mt-2 rounded-lg bg-[#138A62]/10 p-2.5 text-xs text-[#138A62]">{msg}</p>}
            {err && <p className="mt-2 rounded-lg bg-[#D34E5B]/10 p-2.5 text-xs text-[#D34E5B]">{err}</p>}
            <form onSubmit={(e) => void submitVerification(e)} className="mt-3 space-y-3">
              <input
                required
                value={regRef}
                onChange={(e) => setRegRef(e.target.value)}
                placeholder="CIN / GSTIN / DPIIT Registration Reference"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Company domain verification details & official signatory contact..."
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2 text-sm font-semibold text-white">
                Submit for Admin Verification
              </button>
            </form>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
