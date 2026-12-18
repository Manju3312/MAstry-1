"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, FileUp, ShieldCheck } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { AlertBanner, Card, VerificationBadge } from "@/components/ui/Primitives";
import { NotificationPreferencesPanel } from "@/components/NotificationPreferencesPanel";
import { apiFetch } from "@/lib/api";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  audience: string;
  price_inr: number;
  billing_cycle: string;
  features: string[];
}

interface OrgInfo {
  id: string;
  kind: string;
  name: string;
  official_email: string;
  verification_status: string;
}

interface OrgSubmission {
  id: string;
  registration_ref: string;
  document_notes: string;
  status: string;
  review_note?: string | null;
  evidence_url?: string | null;
  created_at: string;
}

export default function CampusSettingsPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [institutionOrg, setInstitutionOrg] = useState<OrgInfo | null>(null);
  const [submissions, setSubmissions] = useState<OrgSubmission[]>([]);
  const [regRef, setRegRef] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadInstitutionVerification() {
    const orgs = await apiFetch<OrgInfo[]>("/api/v1/organizations/me").catch(() => []);
    const inst = orgs.find((o) => o.kind === "institution") || orgs[0] || null;
    setInstitutionOrg(inst);
    if (inst) {
      const res = await apiFetch<{ submissions: OrgSubmission[] }>(
        `/api/v1/organizations/${inst.id}/verification`
      ).catch(() => ({ submissions: [] }));
      setSubmissions(res.submissions || []);
    }
  }

  useEffect(() => {
    let alive = true;
    Promise.all([
      apiFetch<PlanItem[]>("/api/v1/billing/plans").catch(() => []),
      apiFetch<OrgInfo[]>("/api/v1/organizations/me").catch(() => []),
    ]).then(async ([allPlans, orgs]) => {
      if (!alive) return;
      setPlans(allPlans.filter((p) => p.audience === "institution"));
      const inst = orgs.find((o) => o.kind === "institution") || orgs[0] || null;
      setInstitutionOrg(inst);
      if (inst) {
        const res = await apiFetch<{ submissions: OrgSubmission[] }>(
          `/api/v1/organizations/${inst.id}/verification`
        ).catch(() => ({ submissions: [] }));
        if (alive) setSubmissions(res.submissions || []);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  async function submitVerification(e: FormEvent) {
    e.preventDefault();
    if (!institutionOrg) return;
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("registration_ref", regRef);
      form.append("document_notes", notes);
      if (file) form.append("evidence", file);
      await apiFetch(`/api/v1/organizations/${institutionOrg.id}/verification`, {
        method: "POST",
        body: form,
      });
      setNotice("Institution verification dossier uploaded securely for Super Admin approval.");
      setRegRef("");
      setNotes("");
      setFile(null);
      await loadInstitutionVerification();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not submit institution verification.");
    } finally {
      setSubmitting(false);
    }
  }

  async function orderPlan(code: string) {
    setError("");
    setNotice("");
    try {
      const order = await apiFetch<{ order_id: string; plan: string; amount_inr: number }>(
        `/api/v1/billing/orders?plan_code=${encodeURIComponent(code)}`,
        { method: "POST" }
      );
      setNotice(`Institutional checkout order ${order.order_id} prepared for ${order.plan} (INR ${order.amount_inr}).`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to initiate Razorpay checkout order.");
    }
  }

  return (
    <WorkspaceShell
      area="campus"
      title="Institution Verification & Governance"
      subtitle="Verify institutional accreditation, manage DPDP consent safeguards, and configure MAstry Campus."
    >
      {error && <AlertBanner tone="error" className="mb-4">{error}</AlertBanner>}
      {notice && <AlertBanner tone="success" className="mb-4">{notice}</AlertBanner>}

      {institutionOrg && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#075BCC]" />
              <h2 className="text-base font-bold">{institutionOrg.name} — Institutional Verification</h2>
            </div>
            <VerificationBadge
              status={
                institutionOrg.verification_status === "verified"
                  ? "verified_institution"
                  : institutionOrg.verification_status === "pending"
                  ? "pending_verification"
                  : institutionOrg.verification_status
              }
            />
          </div>
          <p className="mt-1 text-xs text-[var(--mastry-muted)]">
            Official Email: {institutionOrg.official_email}. Submit AICTE / UGC / university affiliation proof for Super Admin review.
          </p>

          <form onSubmit={submitVerification} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              required
              value={regRef}
              onChange={(e) => setRegRef(e.target.value)}
              placeholder="AISHE / AICTE / UGC Registration ID"
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
            />
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-xs hover:border-[#075BCC]">
              <span className="flex items-center gap-2 truncate font-medium">
                <FileUp size={15} className="shrink-0 text-[#075BCC]" />
                {file ? file.name : "Upload Accreditation Letter (PDF/Image)"}
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
            <textarea
              required
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Authorized placement officer contact and official domain confirmation..."
              className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#075BCC] px-5 py-2 text-xs font-bold text-white hover:bg-[#071B4B] disabled:opacity-60"
              >
                {submitting ? "Uploading securely..." : "Submit Institution Verification"}
              </button>
            </div>
          </form>

          {submissions.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-[var(--mastry-border)] pt-3">
              {submissions.map((sub) => (
                <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Ref: <strong>{sub.registration_ref}</strong> · {sub.document_notes}
                    {sub.review_note ? ` — Reviewer: ${sub.review_note}` : ""}
                  </span>
                  <div className="flex items-center gap-2">
                    {sub.evidence_url && (
                      <a
                        href={sub.evidence_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#075BCC] hover:underline"
                      >
                        Document <ExternalLink size={11} />
                      </a>
                    )}
                    <VerificationBadge status={sub.status === "approved" ? "verified_institution" : sub.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="mb-6">
        <NotificationPreferencesPanel />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="text-base font-bold">Student Data Privacy Policy</h2>
          <p className="mt-2 text-sm text-[var(--mastry-muted)]">
            Institution admins can invite enrolled students, publish campaigns, and view consented placement analytics. Private student resumes and third-party job applications are never surfaced without explicit consent.
          </p>
        </Card>
        {plans.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{p.name}</h2>
              <span className="text-lg font-extrabold text-[#075BCC]">₹{p.price_inr}/{p.billing_cycle}</span>
            </div>
            <ul className="mt-3 space-y-1 text-sm text-[var(--mastry-muted)]">
              {p.features.map((f) => (
                <li key={f}>• {f}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void orderPlan(p.code)}
              className="mt-4 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white"
            >
              Upgrade MAstry Campus
            </button>
          </Card>
        ))}
      </div>
    </WorkspaceShell>
  );
}
