"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Eye, EyeOff, Globe, Lock, Mail, Phone, ShieldAlert, User } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthContext";
import { apiFetch, type AuthUser } from "@/lib/api";
import { type LoginRole, validateEmailForRole } from "@/lib/emailPolicy";

export function RoleSignupForm({ role }: { role: LoginRole }) {
  const router = useRouter();
  const { setAuthSession } = useAuth();

  const isRecruiter = role === "recruiter";
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [organizationName, setOrganizationName] = useState("");
  const [organizationWebsite, setOrganizationWebsite] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const emailWarning = email.trim() && isRecruiter ? validateEmailForRole(email, "recruiter") : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const domainErr = validateEmailForRole(email, role);
    if (domainErr) {
      setError(domainErr);
      return;
    }
    if (isRecruiter && !organizationName.trim()) {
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
          organization_name: isRecruiter ? organizationName.trim() : null,
          organization_website: isRecruiter && organizationWebsite.trim() ? organizationWebsite.trim() : null,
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

  const loginHref = isRecruiter ? "/recruiter/login" : "/login";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-[#DCE6F5] bg-white shadow-xl shadow-[#061A48]/5 lg:grid-cols-12">
        <div className="mastry-ribbon-gradient flex flex-col justify-between p-8 text-white lg:col-span-5">
          <div>
            <BrandLogo href="/" compact onDark />
            <h1 className="mt-8 text-2xl font-extrabold leading-snug">
              {isRecruiter ? "Create Recruiter Account" : "Create your account"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              {isRecruiter
                ? "Register your organization using an official corporate email address to publish verified requisitions and manage recruitment workflows."
                : "Register with your preferred email address, complete verification, and access MHAstry AI for resumes, interviews, and verified opportunities."}
            </p>
          </div>
          <div className="mt-8 rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-white/90">
            {isRecruiter ? (
              <>
                <strong className="block text-cyan-200">Employer Verification</strong>
                Recruiters must register with an official organization domain email. All employer
                accounts undergo administrative verification prior to publishing requisitions.
              </>
            ) : (
              <>
                <strong className="block text-cyan-200">Candidate Platform</strong>
                Prepare ATS-aligned resumes, conduct structured interview preparation, leverage MHAstry AI, and apply to verified positions.
              </>
            )}
          </div>
        </div>

        <div className="p-8 lg:col-span-7">
          <div className="mb-6">
            <span className="inline-flex rounded-lg bg-[#EFF7FF] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#075BCC]">
              {isRecruiter ? "Recruiter Registration" : "Candidate Registration"}
            </span>
            <h2 className="mt-2 text-xl font-extrabold text-[#061A48]">
              {isRecruiter ? "Register your company" : "Get started on MHAstry"}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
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
                {isRecruiter ? "Professional Company Email" : "Email Address"}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#5A6B8C]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isRecruiter ? "talent@company.com" : "name@example.com"}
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

            {isRecruiter && (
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
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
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
                </Link>
                ,{" "}
                <Link href="/terms" className="font-semibold text-[#075BCC] underline">
                  Terms of Service
                </Link>
                , and{" "}
                <Link href="/ai-policy" className="font-semibold text-[#075BCC] underline">
                  AI Policy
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
                : isRecruiter
                  ? "Create Recruiter Account"
                  : "Create Account"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#5A6B8C]">
            Already registered?{" "}
            <Link href={loginHref} className="font-bold text-[#075BCC] hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
