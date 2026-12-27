"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser, isAdminAccount, isRecruiterAccount } from "@/lib/api";
import { type LoginRole, validateEmailForRole } from "@/lib/emailPolicy";
import { getSupabaseClient } from "@/lib/supabase";

export function RoleLoginForm({ role }: { role: LoginRole }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthSession } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isRecruiter = role === "recruiter";
  const emailWarning = email.trim() && isRecruiter ? validateEmailForRole(email, "recruiter") : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const domainErr = validateEmailForRole(email, role);
    if (domainErr) {
      setError(domainErr);
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: AuthUser }>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setAuthSession(res.access_token, res.user);

      const nextPath = searchParams.get("next");
      if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
        router.push(nextPath);
        return;
      }
      if (isAdminAccount(res.user)) {
        router.push("/admin");
      } else if (isRecruiterAccount(res.user)) {
        router.push("/recruiter");
      } else {
        router.push("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleOAuth() {
    const sb = getSupabaseClient();
    if (!sb) {
      setError("OAuth is not configured on this environment. Use email and password.");
      return;
    }
    const nextPath = searchParams.get("next");
    const safeNext = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "";
    const callbackUrl = safeNext
      ? `${window.location.origin}/auth/callback?role=${encodeURIComponent(role)}&next=${encodeURIComponent(safeNext)}`
      : `${window.location.origin}/auth/callback?role=${encodeURIComponent(role)}`;
    const { error: oauthErr } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl,
      },
    });
    if (oauthErr) {
      setError(oauthErr.message || "Google sign-in is temporarily unavailable. Please try again shortly.");
    }
  }

  const signupHref = isRecruiter ? "/recruiter/signup" : "/signup";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-[#DCE6F5] bg-white shadow-xl shadow-[#061A48]/5 lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="mastry-ribbon-gradient flex flex-col justify-between p-8 text-white lg:col-span-5">
          <div>
            <BrandLogo href="/" compact onDark />
            <h1 className="mt-8 text-2xl font-extrabold leading-snug">
              {isRecruiter ? "Recruiter Workspace Sign In" : "Candidate Sign In"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              {isRecruiter
                ? "Sign in with your official corporate email address to publish verified requisitions, evaluate candidates, and coordinate interviews."
                : "Sign in to explore verified opportunities, optimize ATS-ready resumes with MHAstry AI, and monitor application progress."}
            </p>
          </div>

          <div className="mt-8 space-y-2 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">
              {isRecruiter ? "Corporate Domain Required" : "Candidate Access"}
            </p>
            <p className="text-xs leading-relaxed text-white/90">
              {isRecruiter
                ? "Please use an official organization email address. Personal webmail domains are restricted for recruiter workspaces."
                : "Sign in with any personal, institutional, or work email address to access your Candidate Hub and MHAstry AI workspace."}
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 lg:col-span-7">
          <div className="mb-6">
            <span className="inline-flex rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#075BCC]">
              {isRecruiter ? "Recruiter Access" : "Candidate Portal"}
            </span>
            <h2 className="mt-2 text-xl font-extrabold text-[#061A48]">
              {isRecruiter ? "Sign in as Recruiter" : "Welcome back"}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                {isRecruiter ? "Professional / Company Email" : "Email Address"}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isRecruiter ? "talent@company.com" : "you@example.com"}
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
              </div>
              {emailWarning && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  {emailWarning}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                  Password
                </label>
                <Link href="/forgot-password" className="text-xs font-semibold text-[#075BCC] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-10 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-2 rounded-lg p-1 text-[#5A6B8C] hover:bg-slate-200/60 hover:text-[#061A48]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                <p>{error}</p>
                {error.toLowerCase().includes("verify") && (
                  <Link
                    href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                    className="mt-1.5 inline-block font-bold text-[#075BCC] underline"
                  >
                    Verify this email now →
                  </Link>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || Boolean(emailWarning)}
              className="mastry-ribbon-gradient w-full rounded-xl py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? "Signing in..." : isRecruiter ? "Sign in as Recruiter" : "Sign in"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => void handleGoogleOAuth()}
            className="mt-3 w-full rounded-xl border border-[#DCE6F5] bg-white py-2.5 text-xs font-bold text-[#061A48] hover:bg-[#F8FAFE]"
          >
            {isRecruiter ? "Continue with Google Workspace (Company Email)" : "Continue with Google"}
          </button>

          <p className="mt-6 text-center text-xs text-[#5A6B8C]">
            New to MHAstry?{" "}
            <Link href={signupHref} className="font-bold text-[#075BCC] hover:underline">
              {isRecruiter ? "Create your recruiter account" : "Create your account"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
