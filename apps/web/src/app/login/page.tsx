"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, GraduationCap, Lock, Mail, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser, isAdminAccount, isRecruiterAccount } from "@/lib/api";
import { type LoginRole, validateEmailForRole } from "@/lib/emailPolicy";
import { getSupabaseClient } from "@/lib/supabase";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthSession } = useAuth();

  const initialRole: LoginRole = searchParams.get("role") === "recruiter" ? "recruiter" : "student";
  const [role, setRole] = useState<LoginRole>(initialRole);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const emailWarning = email.trim() && role === "recruiter" ? validateEmailForRole(email, "recruiter") : null;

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
      if (nextPath && nextPath.startsWith("/")) {
        router.push(nextPath);
        return;
      }
      if (isAdminAccount(res.user)) {
        router.push("/admin");
      } else if (role === "recruiter" || isRecruiterAccount(res.user)) {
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
    await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?role=${role}`,
      },
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-[#DCE6F5] bg-white shadow-xl shadow-[#061A48]/5 lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="mastry-ribbon-gradient flex flex-col justify-between p-8 text-white lg:col-span-5">
          <div>
            <BrandLogo href="/" compact />
            <h1 className="mt-8 text-2xl font-extrabold leading-snug">
              Sign in to your MAstry workspace
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              Choose your role to continue—Students access verified jobs &amp; unified MAstry AI, and
              Recruiters sign in with their professional company email.
            </p>
          </div>

          <div className="mt-8 space-y-3 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">
              Two-Role Access Policy
            </p>
            <p className="text-xs leading-relaxed text-white/90">
              <strong>Student:</strong> Any personal or college email.
              <br />
              <strong>Recruiter:</strong> Official company email required (personal webmail blocked).
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 lg:col-span-7">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F2F6FC] p-1.5">
            <button
              type="button"
              onClick={() => {
                setRole("student");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                role === "student"
                  ? "bg-white text-[#061A48] shadow-xs"
                  : "text-[#5A6B8C] hover:text-[#061A48]"
              }`}
            >
              <GraduationCap className="h-4 w-4 text-[#075BCC]" />
              Student
            </button>
            <button
              type="button"
              onClick={() => {
                setRole("recruiter");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                role === "recruiter"
                  ? "bg-white text-[#061A48] shadow-xs"
                  : "text-[#5A6B8C] hover:text-[#061A48]"
              }`}
            >
              <Building2 className="h-4 w-4 text-[#079BEA]" />
              Recruiter
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                {role === "recruiter" ? "Professional / Company Email" : "Email Address"}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === "recruiter" ? "talent@company.com" : "you@example.com"}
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
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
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
              {loading ? "Signing in..." : `Sign in as ${role === "recruiter" ? "Recruiter" : "Student"}`}
            </button>
          </form>

          {role === "student" && (
            <button
              type="button"
              onClick={() => void handleGoogleOAuth()}
              className="mt-3 w-full rounded-xl border border-[#DCE6F5] bg-white py-2.5 text-xs font-bold text-[#061A48] hover:bg-[#F8FAFE]"
            >
              Continue with Google (Student)
            </button>
          )}

          <p className="mt-6 text-center text-xs text-[#5A6B8C]">
            New to MAstry?{" "}
            <Link href={`/signup?role=${role}`} className="font-bold text-[#075BCC] hover:underline">
              Create your {role} account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <LoginFormInner />
    </Suspense>
  );
}
