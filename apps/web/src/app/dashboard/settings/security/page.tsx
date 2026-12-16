"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock, StatusBadge } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function SecuritySettingsPage() {
  const [profile, setProfile] = useState<{ email: string; email_verified: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ email: string; email_verified: boolean }>("/profiles/me")
      .then(setProfile)
      .catch(() => {});
  }, []);

  async function sendOtp() {
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{ message: string; development_code?: string }>("/auth/otp/send", { method: "POST" });
      if (res.development_code) {
        setDevOtp(res.development_code);
        setCode(res.development_code);
      }
      setMessage(res.message);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not send verification code.");
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/auth/otp/verify", { method: "POST", body: JSON.stringify({ code }) });
      setMessage("Email verified successfully.");
      setProfile((p) => (p ? { ...p, email_verified: true } : p));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Invalid code.");
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="Security & Email Verification"
      subtitle="Protect your account and verify your email before submitting authorized job applications."
    >
      <div className="mb-4">
        <Link href="/dashboard/settings" className="text-sm font-semibold text-[#075BCC] hover:underline">
          ← Back to Settings
        </Link>
      </div>

      {!profile ? (
        <LoadingBlock label="Checking account security..." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Email Verification</h2>
              <StatusBadge status={profile.email_verified ? "verified" : "pending"} />
            </div>
            <p className="mt-2 text-sm text-[var(--mastry-muted)]">Primary email: {profile.email}</p>
            {message && <p className="mt-3 rounded-lg bg-[#EFF8FF] p-2.5 text-xs text-[#071B4B]">{message}</p>}
            {error && <p className="mt-3 rounded-lg bg-[#D34E5B]/10 p-2.5 text-xs text-[#D34E5B]">{error}</p>}
            {devOtp && <p className="mt-2 text-xs font-mono text-[#075BCC]">Local dev OTP: {devOtp}</p>}
            {!profile.email_verified && (
              <div className="mt-4 space-y-3">
                <button
                  onClick={() => void sendOtp()}
                  className="rounded-xl border border-[#075BCC] px-4 py-2 text-xs font-semibold text-[#075BCC]"
                >
                  Send Verification Code
                </button>
                <form onSubmit={(e) => void verifyOtp(e)} className="flex gap-2">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm"
                  />
                  <button type="submit" className="rounded-xl bg-[#075BCC] px-4 py-2 text-xs font-semibold text-white">
                    Verify
                  </button>
                </form>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-bold">Password & Session Hygiene</h2>
            <p className="mt-2 text-sm text-[var(--mastry-muted)]">
              Sessions are stored in HTTP-only cookies and validated server-side for every API action.
            </p>
            <Link
              href="/forgot-password"
              className="mt-4 inline-block rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-xs font-semibold hover:border-[#075BCC]"
            >
              Reset Password via Email OTP
            </Link>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
