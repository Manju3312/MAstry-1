"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Globe, GraduationCap, Lock, Mail, Phone, ShieldAlert, User } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser } from "@/lib/api";
import { type LoginRole, validateEmailForRole } from "@/lib/emailPolicy";

function SignupFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuthSession } = useAuth();

  const initialRole: LoginRole = searchParams.get("role") === "recruiter" ? "recruiter" : "student";
  const [role, setRole] = useState<LoginRole>(initialRole);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationWebsite, setOrganizationWebsite] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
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
    if (role === "recruiter" && !organizationName.trim()) {
      setError("Company or organization name is required for Recruiter accounts.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please accept the Privacy Policy and Terms of Service.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{
        access_token: string;
        user: AuthUser;
        email_sent?: boolean;
        development_code?: string | null;
      }>("/auth/signup", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          email: email.trim().toLowerCase(),
          password,
          account_type: role,
          organization_name: role === "recruiter" ? organizationName.trim() : null,
          organization_website: role === "recruiter" && organizationWebsite.trim() ? organizationWebsite.trim() : null,
          accepted_terms: acceptedTerms,
        }),
      });
      setAuthSession(res.access_token, res.user);
      const qp = new URLSearchParams();
      qp.set("email", res.user.email);
      if (res.development_code) qp.set("dev_code", res.development_code);
      if (res.email_sent === false) qp.set("email_sent", "0");
      router.push(`/verify-email?${qp.toString()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-[#DCE6F5] bg-white shadow-xl shadow-[#061A48]/5 lg:grid-cols-12">
        <div className="mastry-ribbon-gradient flex flex-col justify-between p-8 text-white lg:col-span-5">
          <div>
            <BrandLogo href="/" compact />
            <h1 className="mt-8 text-2xl font-extrabold leading-snug">
              Create your MAstry account
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              One unified ecosystem for Students and Recruiters—with a single MAstry AI across resumes,
              interviews, job discovery, and hiring.
            </p>
          </div>
          <div className="mt-8 rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-white/90">
            {role === "recruiter" ? (
              <>
                <strong className="block text-cyan-200">Recruiter Verification</strong>
                Recruiters must sign up using an official company domain email. Your company goes
                through admin verification before jobs go live.
              </>
            ) : (
              <>
                <strong className="block text-cyan-200">Student Launchpad</strong>
                Students can join with any email, verify with a quick OTP, and start using MAstry AI
                immediately.
              </>
            )}
          </div>
        </div>

        <div className="p-8 lg:col-span-7">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F2F6FC] p-1.5">
            <button
              type="button"
              onClick={() => {
                setRole("student");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                role === "student" ? "bg-white text-[#061A48] shadow-xs" : "text-[#5A6B8C]"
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
                role === "recruiter" ? "bg-white text-[#061A48] shadow-xs" : "text-[#5A6B8C]"
              }`}
            >
              <Building2 className="h-4 w-4 text-[#079BEA]" />
              Recruiter
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                Full Name
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                {role === "recruiter" ? "Professional Company Email" : "Email Address"}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === "recruiter" ? "you@yourcompany.com" : "you@gmail.com"}
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
              </div>
              {emailWarning && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  {emailWarning}
                </p>
              )}
              <p className="mt-1 text-[11px] text-[#5A6B8C]">
                A 6-digit verification code will be sent directly to this email address.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                Mobile Number
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="tel"
                  required
                  minLength={10}
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#5A6B8C]">
                Saved to your profile for recruiter/interview contact (verification runs via free Email OTP).
              </p>
            </div>

            {role === "recruiter" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                    Company Name
                  </label>
                  <div className="relative mt-1.5">
                    <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                    <input
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="Acme Labs Pvt Ltd"
                      className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                    Company Website
                  </label>
                  <div className="relative mt-1.5">
                    <Globe className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                    <input
                      type="url"
                      value={organizationWebsite}
                      onChange={(e) => setOrganizationWebsite(e.target.value)}
                      placeholder="https://yourcompany.com"
                      className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#495A7A]">
                Password (min 8 chars)
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] py-2.5 pl-10 pr-3.5 text-sm text-[#061A48] outline-none focus:border-[#075BCC]"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-[#5A6B8C]">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I agree to the{" "}
                <Link href="/privacy" className="font-semibold text-[#075BCC] underline">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" className="font-semibold text-[#075BCC] underline">
                  Terms of Service
                </Link>
                .
              </span>
            </label>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || Boolean(emailWarning)}
              className="mastry-ribbon-gradient w-full rounded-xl py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {loading
                ? "Creating account..."
                : `Create ${role === "recruiter" ? "Recruiter" : "Student"} Account`}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#5A6B8C]">
            Already registered?{" "}
            <Link href={`/login?role=${role}`} className="font-bold text-[#075BCC] hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12"><div className="h-96 animate-pulse rounded-3xl bg-white" /></div>}>
      <SignupFormInner />
    </Suspense>
  );
}
