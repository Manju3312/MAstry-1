"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, VerificationBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

interface CompanyData {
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

export default function RecruiterCompanyPage() {
  const [form, setForm] = useState<CompanyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<CompanyData>("/recruiter/company")
      .then(setForm)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load company."))
      .finally(() => setLoading(false));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await apiFetch("/recruiter/company", {
        method: "PUT",
        body: JSON.stringify({
          name: form.name,
          legal_name: form.legal_name,
          website: form.website,
          official_email: form.official_email,
          industry: form.industry,
          city: form.city,
          state: form.state,
          description: form.description,
        }),
      });
      setMessage("Company profile updated.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update company.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkspaceShell
      area="company_admin"
      title="Company Profile"
      subtitle="Manage legal employer identity, verification documents, and recruiting team permissions."
    >
      <div className="mb-4 flex flex-wrap gap-3">
        <Link
          href="/recruiter/company/verification"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Verification Status →
        </Link>
        <Link
          href="/recruiter/team"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
        >
          Recruiter Team →
        </Link>
      </div>

      {loading ? (
        <LoadingBlock label="Loading company details..." />
      ) : !form ? (
        <Card><p className="text-sm text-[#D34E5B]">{error}</p></Card>
      ) : (
        <Card className="max-w-3xl">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">{form.name}</h2>
            <VerificationBadge
              status={
                form.verification_status === "verified"
                  ? "verified_company"
                  : form.verification_status === "pending"
                  ? "pending_verification"
                  : form.verification_status
              }
            />
          </div>
          {message && <p className="mb-3 rounded-xl bg-[#138A62]/10 p-3 text-sm text-[#138A62]">{message}</p>}
          {error && <p className="mb-3 rounded-xl bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">{error}</p>}
          <form onSubmit={(e) => void save(e)} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Brand Name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Legal Name</label>
              <input
                value={form.legal_name}
                onChange={(e) => setForm({ ...form, legal_name: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Official Email</label>
              <input
                value={form.official_email}
                onChange={(e) => setForm({ ...form, official_email: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Website</label>
              <input
                value={form.website || ""}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Industry</label>
              <input
                value={form.industry || ""}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">City</label>
              <input
                value={form.city || ""}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">About Company</label>
              <textarea
                rows={4}
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                disabled={saving}
                type="submit"
                className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B]"
              >
                {saving ? "Saving..." : "Save Company Profile"}
              </button>
            </div>
          </form>
        </Card>
      )}
    </WorkspaceShell>
  );
}
