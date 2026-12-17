"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, FileUp, ShieldCheck } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, EmptyState, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CompanyInfo {
  id: string;
  kind?: string;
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

interface OrgVerificationSubmission {
  id: string;
  registration_ref: string;
  document_notes: string;
  status: string;
  review_note?: string | null;
  evidence_url?: string | null;
  created_at: string;
}

export default function RecruiterOnboardingPage() {
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [submissions, setSubmissions] = useState<OrgVerificationSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [regRef, setRegRef] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Fallback company creation fields when user has no company yet
  const [newName, setNewName] = useState("");
  const [newLegalName, setNewLegalName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newCity, setNewCity] = useState("Bengaluru");

  async function loadAll() {
    setLoading(true);
    setErr("");
    try {
      const orgs = await apiFetch<CompanyInfo[]>("/api/v1/organizations/me").catch(() => []);
      let activeOrg: CompanyInfo | null = orgs.find((o) => o.kind !== "institution") || orgs[0] || null;
      if (!activeOrg) {
        activeOrg = await apiFetch<CompanyInfo>("/api/v1/recruiter/company").catch(() => null);
      }
      setCompany(activeOrg);
      if (activeOrg) {
        const verRes = await apiFetch<{ submissions: OrgVerificationSubmission[] }>(
          `/api/v1/organizations/${activeOrg.id}/verification`
        ).catch(() => ({ submissions: [] }));
        setSubmissions(verRes.submissions || []);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not load organization verification.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function createOrganization(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setSubmitting(true);
    try {
      await apiFetch("/api/v1/organizations", {
        method: "POST",
        body: JSON.stringify({
          kind: "employer",
          name: newName,
          legal_name: newLegalName || newName,
          official_email: newEmail,
          website: newWebsite || undefined,
          city: newCity || undefined,
        }),
      });
      setMsg("Company registered in pending status. Now upload verification proof below.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not register company.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitVerification(e: FormEvent) {
    e.preventDefault();
    if (!company) return;
    setErr("");
    setMsg("");
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("registration_ref", regRef);
      form.append("document_notes", notes);
      if (file) form.append("evidence", file);

      await apiFetch(`/api/v1/organizations/${company.id}/verification`, {
        method: "POST",
        body: form,
      });
      setMsg("Verification dossier uploaded securely to organization-verification-private for admin review.");
      setRegRef("");
      setNotes("");
      setFile(null);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell
      area="company_admin"
      title="Company Onboarding & Verification"
      subtitle="Verified Company status is approved by MAstry Super Admins after reviewing legal documents."
    >
      {loading ? (
        <LoadingBlock label="Checking verification checklist..." />
      ) : !company ? (
        <Card className="max-w-2xl">
          <h2 className="text-base font-bold">Register Your Organization</h2>
          <p className="mt-1 text-xs text-[var(--mastry-muted)]">
            Create your employer profile first, then upload registration evidence for verification.
          </p>
          {err && <p className="mt-3 rounded-lg bg-[#D34E5B]/10 p-2.5 text-xs text-[#D34E5B]">{err}</p>}
          <form onSubmit={createOrganization} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Display / Brand Name"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              value={newLegalName}
              onChange={(e) => setNewLegalName(e.target.value)}
              placeholder="Registered Legal Name"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Official Business Email"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              value={newWebsite}
              onChange={(e) => setNewWebsite(e.target.value)}
              placeholder="https://company.com"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <input
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="Headquarters City"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm sm:col-span-2"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-xs font-bold text-white sm:col-span-2"
            >
              {submitting ? "Creating..." : "Create Organization Profile"}
            </button>
          </form>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">{company.name}</h2>
                <VerificationBadge
                  status={
                    company.verification_status === "verified"
                      ? "verified_company"
                      : company.verification_status === "pending"
                      ? "pending_verification"
                      : company.verification_status
                  }
                />
              </div>
              <p className="text-xs text-[var(--mastry-muted)]">Legal Name: {company.legal_name}</p>
              <p className="text-sm text-[var(--mastry-muted)]">Official Email: {company.official_email}</p>
              <p className="text-sm text-[var(--mastry-muted)]">Website: {company.website || "Add website in Company profile"}</p>
              <div className="rounded-xl bg-[#EFF8FF] p-3 text-xs text-[#071B4B]">
                Verified Company status is never auto-granted at signup. Upload incorporation proof, GSTIN, or CIN documents for private admin inspection.
              </div>
              <Link href="/recruiter/company" className="inline-block text-xs font-semibold text-[#075BCC] underline">
                Edit Company Details →
              </Link>
            </Card>

            <Card>
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#075BCC]" />
                <h2 className="text-base font-bold">Submit Organization Verification Proof</h2>
              </div>
              {msg && <p className="mt-2 rounded-lg bg-[#138A62]/10 p-2.5 text-xs font-semibold text-[#138A62]">{msg}</p>}
              {err && <p className="mt-2 rounded-lg bg-[#D34E5B]/10 p-2.5 text-xs font-semibold text-[#D34E5B]">{err}</p>}
              <form onSubmit={submitVerification} className="mt-3 space-y-3">
                <input
                  required
                  value={regRef}
                  onChange={(e) => setRegRef(e.target.value)}
                  placeholder="CIN / GSTIN / DPIIT / LLPIN Registration Reference"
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
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-4 py-3 text-xs hover:border-[#075BCC]">
                  <span className="flex items-center gap-2 font-medium">
                    <FileUp size={15} className="text-[#075BCC]" />
                    {file ? file.name : "Upload Incorporation / GST Certificate to private vault"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#075BCC] px-5 py-2 text-xs font-bold text-white hover:bg-[#071B4B] disabled:opacity-60"
                >
                  {submitting ? "Uploading securely..." : "Submit for Admin Verification"}
                </button>
              </form>
            </Card>
          </div>

          <Card>
            <h2 className="text-base font-bold">Submitted Organization Verification Dossiers</h2>
            <div className="mt-3 space-y-3">
              {submissions.length === 0 ? (
                <EmptyState
                  title="No verification submissions yet"
                  description="Submit your company registration reference and certificate above to trigger admin review."
                />
              ) : (
                submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">Ref: {sub.registration_ref}</span>
                      <VerificationBadge
                        status={
                          sub.status === "approved"
                            ? "verified_company"
                            : sub.status === "pending"
                            ? "pending_verification"
                            : sub.status
                        }
                      />
                    </div>
                    <p className="mt-1 text-[var(--mastry-muted)]">{sub.document_notes}</p>
                    <p className="mt-1 text-[11px] text-[var(--mastry-muted)]">
                      Submitted {new Date(sub.created_at).toLocaleString()}
                    </p>
                    {sub.review_note && (
                      <p className="mt-2 rounded-lg border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-2 text-[11px]">
                        <strong>Admin Feedback:</strong> {sub.review_note}
                      </p>
                    )}
                    {sub.evidence_url && (
                      <a
                        href={sub.evidence_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-[#075BCC] hover:underline"
                      >
                        View Uploaded Document <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
