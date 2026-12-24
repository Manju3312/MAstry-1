"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";
import { useAuth } from "@/components/AuthContext";
import { API_V1, apiFetch, getStoredToken } from "@/lib/api";

export default function GrievancePage() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState("Privacy / Data Request (DPDP)");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTicketId(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ id: string; status: string }>("/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          email: (email || user?.email || "").trim(),
          subject: `[${category}] ${subject.trim()}`,
          message: message.trim(),
        }),
      });
      setTicketId(res.id);
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit request. Please check your details and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExportData() {
    setError(null);
    setExporting(true);
    try {
      const token = getStoredToken();
      const resp = await fetch(`${API_V1}/profiles/me/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!resp.ok) {
        throw new Error("Please sign in first to export your personal data archive.");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "mastry-data-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Data export failed.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <LegalLayout
      title="Grievance Redressal, Security & Data Requests"
      subtitle="Aligned with India's DPDP Act 2023 and IT (Intermediary Guidelines) Rules 2021. Exercise your data rights, report fake jobs or safety issues, or reach our Grievance Officer."
    >
      <LegalSection id="self-service" title="1. Self-Service Data Rights">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F5] bg-[#F8FAFE] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#061A48]">Download My Personal Data (JSON)</h3>
            <p className="mt-1 text-xs text-[#495A7A]">
              Export your profile, education, skills, resume metadata, applications, consent records, and
              active AI memory items directly from <code>GET /api/v1/profiles/me/export</code>.
            </p>
          </div>
          {user ? (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportData()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-bold text-white hover:bg-[#064CA8] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Preparing…" : "Export My Data"}
            </button>
          ) : (
            <Link
              href="/login"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#075BCC] bg-white px-4 py-2 text-xs font-bold text-[#075BCC] hover:bg-[#075BCC]/5"
            >
              Sign in to Export
            </Link>
          )}
        </div>
        <p className="text-xs text-[#5A6B8C]">
          To update profile visibility or request account deletion, use your{" "}
          <Link href="/dashboard" className="font-semibold text-[#075BCC] underline">Student Hub</Link>{" "}
          or submit an erasure request in the form below (<code>DELETE /api/v1/profiles/me</code>).
        </p>
      </LegalSection>

      <LegalSection id="grievance-officer" title="2. Grievance Officer & Response Timelines">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#DCE6F5] p-4 text-xs space-y-1.5">
            <p className="font-bold text-[#061A48]">Designated Grievance Officer</p>
            <p><strong>Name:</strong> [Insert Appointed Grievance Officer Name]</p>
            <p><strong>Entity:</strong> [Insert Registered Legal Entity Name]</p>
            <p><strong>Email:</strong> [Insert Official Grievance / Legal Email]</p>
            <p><strong>Address:</strong> [Insert Registered Office Address, India]</p>
          </div>
          <div className="rounded-2xl border border-[#DCE6F5] p-4 text-xs space-y-1.5">
            <p className="font-bold text-[#061A48]">Target Resolution Timelines</p>
            <p><strong>Acknowledgement:</strong> Within 24 hours (target)</p>
            <p><strong>Fake Job / Urgent Safety / Minor Data Reports:</strong> Prioritized review</p>
            <p><strong>General Grievance &amp; DPDP Requests:</strong> Within 15–30 days (subject to identity verification)</p>
          </div>
        </div>
      </LegalSection>

      <LegalSection id="submit-request" title="3. Submit a Grievance, Safety Report or Data Request">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 max-w-2xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#061A48] mb-1">Your Email</label>
              <input
                type="email"
                required
                value={email || user?.email || ""}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#061A48] mb-1">Request Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
              >
                <option>Privacy / Data Request (DPDP)</option>
                <option>Account Deletion / Consent Withdrawal</option>
                <option>Minor / Parental Consent Request</option>
                <option>Fake Job / Scam / Fee Demand Report</option>
                <option>Community Safety / Abuse Report</option>
                <option>AI Output / Resume Accuracy Concern</option>
                <option>Security Vulnerability Disclosure</option>
                <option>General Legal / Terms Inquiry</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#061A48] mb-1">Subject</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your request or report"
              className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#061A48] mb-1">Details</label>
            <textarea
              required
              minLength={5}
              maxLength={4500}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue, affected job URL or message, or data right you are exercising. Do NOT include passwords, OTPs, or payment details."
              className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3.5 py-2.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {ticketId && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Your request has been securely recorded (Reference ID: <code>{ticketId}</code>).
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#061A48] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#075BCC] disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Submitting…" : "Submit Request"}
          </button>
        </form>
      </LegalSection>
    </LegalLayout>
  );
}
