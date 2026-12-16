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

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) setDevCode(c);
  }, []);

  async function resend() {
    setErr("");
    try {
      const r = await apiFetch<{ message: string; development_code?: string }>("/api/v1/auth/otp/send", { method: "POST" });
      setMsg(r.message);
      if (r.development_code) setDevCode(r.development_code);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const r = await apiFetch<{ user: { account_type: string } }>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      if (r.user.account_type === "student") router.replace("/onboarding");
      else if (r.user.account_type === "institution") router.replace("/campus/dashboard");
      else router.replace("/recruiter/onboarding");
    } catch (e: any) {
      setErr(e.message);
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
        <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white">Verify &amp; Continue</button>
      </form>
      <button type="button" onClick={() => void resend()} className="mt-3 w-full text-xs font-semibold text-[#075BCC]">Resend code</button>
    </div>
  );
}
