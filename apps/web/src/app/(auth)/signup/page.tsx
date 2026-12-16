"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { apiFetch, setSessionToken } from "@/lib/api";
import { validateRoleEmail } from "@/lib/emailPolicy";

const ROLE_OPTIONS = [
  { k: "student", l: "Student", hint: "Any email" },
  { k: "recruiter", l: "Recruiter", hint: "Work domain" },
  { k: "employer", l: "Employer Org", hint: "Company domain" },
  { k: "institution", l: "Institution", hint: "School/College domain" },
];

export default function SignupPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [accepted, setAccepted] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const isOrgRole = accountType !== "student";
  const emailPlaceholder =
    accountType === "student"
      ? "you@gmail.com or college email"
      : accountType === "institution"
        ? "tpo@college.ac.in"
        : "hr@company.com";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const domainError = validateRoleEmail(email, accountType);
    if (domainError) {
      setErr(domainError);
      return;
    }

    setBusy(true);
    setErr("");
    try {
      const res = await apiFetch<{ access_token: string; development_code?: string }>("/api/v1/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          account_type: accountType,
          accepted_terms: accepted,
          organization_name: orgName || undefined,
          organization_website: orgWebsite || undefined,
        }),
      });
      setSessionToken(res.access_token);
      router.replace(`/verify-email${res.development_code ? `?code=${res.development_code}` : ""}`);
    } catch (e: any) {
      setErr(e.message || "Signup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Create MAstry™ Account</h1>
      <p className="mt-1 text-pretty text-sm text-[var(--mastry-muted)]">Select your role to start verified onboarding.</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {ROLE_OPTIONS.map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => {
              setAccountType(t.k);
              setErr("");
            }}
            className={`rounded-xl border px-3 py-2 text-left transition-colors duration-150 ${
              accountType === t.k
                ? "border-[#075BCC] bg-[var(--mastry-light-blue)] text-[#075BCC] dark:text-[#7CC4FF]"
                : "border-[var(--mastry-border)] bg-[var(--mastry-bg)] hover:border-[#075BCC]/50"
            }`}
          >
            <div className="text-xs font-bold">{t.l}</div>
            <div className="text-[10px] font-medium opacity-80">{t.hint}</div>
          </button>
        ))}
      </div>

      <div
        className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-medium ${
          isOrgRole
            ? "bg-[#C47A13]/10 text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300"
            : "bg-[#138A62]/10 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
        }`}
      >
        {isOrgRole
          ? "Dedicated organization or school/college domain email required. Personal @gmail.com / @yahoo.com addresses are blocked."
          : "Students can sign up or sign in with any valid email address (Gmail, Outlook, college email, etc.)."}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="signup-name" className="mb-1 block text-xs font-semibold">Full name</label>
          <input
            id="signup-name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#075BCC]"
          />
        </div>
        <div>
          <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold">
            {isOrgRole ? "Official domain email" : "Email address"}
          </label>
          <input
            id="signup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={emailPlaceholder}
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#075BCC]"
          />
        </div>
        <div>
          <label htmlFor="signup-password" className="mb-1 block text-xs font-semibold">Password (min 8 chars)</label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPw ? "text" : "password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 pr-10 text-sm outline-none focus:border-[#075BCC]"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--mastry-muted)]"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        {isOrgRole && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-org" className="mb-1 block text-xs font-semibold">Organization / College</label>
              <input
                id="signup-org"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Official name"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#075BCC]"
              />
            </div>
            <div>
              <label htmlFor="signup-web" className="mb-1 block text-xs font-semibold">Official website</label>
              <input
                id="signup-web"
                value={orgWebsite}
                onChange={(e) => setOrgWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#075BCC]"
              />
            </div>
          </div>
        )}
        <label className="flex items-start gap-2 pt-0.5 text-xs text-[var(--mastry-muted)]">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5" />
          <span>
            I accept the <Link href="/privacy" className="text-[#075BCC] underline">Privacy Policy (DPDP)</Link> and{" "}
            <Link href="/terms" className="text-[#075BCC] underline">Terms</Link>.
          </span>
        </label>
        {err && <p className="rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 px-3 py-2 text-xs text-[#D34E5B]">{err}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#071B4B] active:scale-[0.99] disabled:opacity-50"
        >
          {busy ? "Creating account..." : "Create Account"}
        </button>
      </form>
      <OAuthButtons
        mode="signup"
        accountType={accountType}
        organizationName={orgName}
        organizationWebsite={orgWebsite}
        acceptedTerms={accepted}
        onError={setErr}
      />
      <p className="mt-4 text-center text-xs text-[var(--mastry-muted)]">
        Already registered? <Link href="/login" className="font-semibold text-[#075BCC] hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
