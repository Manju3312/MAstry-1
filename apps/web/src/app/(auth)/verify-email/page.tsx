"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function VerifyEmailPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) {
      setDevCode(c);
      setCode(c);
    }
  }, []);

  async function resend() {
    if (busy) return;
    setErr("");
    setBusy(true);
    try {
      const r = await apiFetch<{ message: string; development_code?: string }>("/api/v1/auth/otp/send", { method: "POST" });
      setMsg(r.message);
      if (r.development_code) {
        setDevCode(r.development_code);
        setCode(r.development_code);
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr("");
    setBusy(true);
    try {
      const r = await apiFetch<{ user: { account_type: string; pending_role_requests?: Array<{ status: string }> } }>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ code: code.trim() }),
      });
      const sp = new URLSearchParams(window.location.search);
      const hasPending = (r.user.pending_role_requests || []).some((req) => req.status === "pending") || sp.has("requested");
      if (r.user.account_type === "institution") router.replace("/campus/dashboard");
      else if (r.user.account_type === "employer") router.replace("/recruiter/company");
      else if (r.user.account_type === "recruiter") router.replace("/recruiter/dashboard");
      else if (hasPending) router.replace("/pending-approval");
      else router.replace("/onboarding");
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold">Verify Your Email</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Enter the 6-digit code sent to your email address.</p>
      {devCode && <div className="mt-3 rounded-xl bg-[#EFF8FF] p-3 text-xs font-semibold text-[#075BCC]">Development OTP: {devCode}</div>}
      {msg && <p className="mt-2 text-xs text-[#138A62]">{msg}</p>}
      <form onSubmit={verify} className="mt-4 space-y-3">
        <input required maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit OTP" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        {err && <p className="text-xs text-[#D34E5B]">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "Verifying..." : "Verify & Continue"}
        </button>
      </form>
      <button type="button" disabled={busy} onClick={() => void resend()} className="mt-3 w-full text-xs font-semibold text-[#075BCC] disabled:opacity-50">Resend code</button>
    </div>
  );
}
