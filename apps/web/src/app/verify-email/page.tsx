"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Mail, MailCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser, isRecruiterAccount } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";

function VerifyEmailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setAuthSession } = useAuth();

  const initialEmail = searchParams.get("email") || user?.email || "";
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(searchParams.get("dev_code") || "");
  const initialEmailFailed = searchParams.get("email_sent") === "0";
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState(
    initialEmailFailed
      ? "Email delivery did not succeed on signup. Click 'Resend verification code' below or verify the email address."
      : ""
  );
  const [loading, setLoading] = useState(false);

  const activeEmail = (email || user?.email || "").trim().toLowerCase();

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEmail) {
      setError("Enter the email address you registered with.");
      return;
    }
    setLoading(true);
    setError("");
    setStatusMsg("");
    try {
      const res = await apiFetch<{
        email_verified: boolean;
        access_token?: string;
        user: AuthUser;
      }>("/auth/otp/verify", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          email: activeEmail,
          code: code.trim(),
        }),
      });
      if (res.access_token) {
        setAuthSession(res.access_token, res.user);
      }
      setStatusMsg("Email verified! Redirecting...");
      const { isAdminAccount } = await import("@/lib/api");
      router.push(isAdminAccount(res.user) ? "/admin" : isRecruiterAccount(res.user) ? "/recruiter" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code.");
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (!activeEmail) {
      setError("Enter the email address you registered with first.");
      return;
    }
    setError("");
    setStatusMsg("");
    try {
      const res = await apiFetch<{
        message: string;
        email?: string;
        email_sent?: boolean;
        already_verified?: boolean;
        development_code?: string | null;
      }>("/auth/otp/send", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: activeEmail }),
      });
      if (res.development_code) setCode(res.development_code);
      if (res.already_verified) {
        setStatusMsg(res.message);
      } else if (res.email_sent === false) {
        setError("Our email delivery service is temporarily unable to send the verification code. Please try again shortly or select 'Continue with Google' below to verify your account immediately.");
      } else {
        setStatusMsg(res.message || `Verification code sent to ${activeEmail}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    }
  }

  async function verifyWithGoogle() {
    setError("");
    const sb = getSupabaseClient();
    if (!sb) {
      setError("Google verification is not configured on this environment.");
      return;
    }
    const { error: oauthErr } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?role=student`,
      },
    });
    if (oauthErr) {
      setError(oauthErr.message || "Google verification is temporarily unavailable. Please try again shortly.");
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF7FF] text-[#075BCC]">
          <MailCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-[#061A48]">Verify your email</h1>
        <p className="mt-1 text-sm text-[#5A6B8C]">
          A 6-digit verification code is sent directly to{" "}
          <strong className="text-[#061A48]">{activeEmail || "the email you entered"}</strong>.
        </p>

        <form onSubmit={verifyCode} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
              Your Registered Email
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
              <input
                type="email"
                required
                value={email || user?.email || ""}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
              6-Digit Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#061A48] outline-none focus:border-[#075BCC]"
            />
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          {statusMsg && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mastry-ribbon-gradient w-full rounded-xl py-3 text-sm font-bold text-white"
          >
            {loading ? "Verifying..." : "Verify & Sign In"}
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-2.5 text-center">
          <button
            type="button"
            onClick={() => void verifyWithGoogle()}
            className="w-full rounded-xl border border-[#DCE6F5] bg-white py-2.5 text-xs font-bold text-[#061A48] hover:bg-[#F8FAFE]"
          >
            Continue with Google (instant email verification)
          </button>
          <button
            type="button"
            onClick={() => void resendCode()}
            className="text-xs font-bold text-[#075BCC] hover:underline"
          >
            Resend verification code to {activeEmail || "this email"}
          </button>
          <Link href="/login" className="text-xs text-[#5A6B8C] hover:text-[#061A48]">
            Already verified? Sign in →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-14"><div className="h-72 animate-pulse rounded-3xl bg-white" /></div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
