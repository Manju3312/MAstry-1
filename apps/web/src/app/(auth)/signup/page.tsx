"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { apiFetch, setSessionToken } from "@/lib/api";
import { validateRoleEmail } from "@/lib/emailPolicy";

export default function SignupPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [accepted, setAccepted] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const isOrgRole = accountType !== "student";
  const emailPlaceholder =
    accountType === "student"
      ? "Any email address (Gmail, college, etc.)"
      : accountType === "institution"
        ? "Official institution email (e.g. tpo@college.ac.in)"
        : "Official work email (e.g. hr@company.com)";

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
      <h1 className="text-2xl font-extrabold">Create MAstry™ Account</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Choose your role to start onboarding.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {[
          { k: "student", l: "Student" },
          { k: "recruiter", l: "Recruiter" },
          { k: "employer", l: "Employer Org" },
          { k: "institution", l: "Institution" },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => {
              setAccountType(t.k);
              setErr("");
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${accountType === t.k ? "border-[#075BCC] bg-[#EFF8FF] text-[#075BCC]" : "border-[var(--mastry-border)]"}`}
          >
            {t.l}
          </button>
        ))}
      </div>

      <div className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-medium ${isOrgRole ? "bg-[#C47A13]/10 text-[#C47A13]" : "bg-[#138A62]/10 text-[#138A62]"}`}>
        {isOrgRole
          ? "Dedicated organization or school/college domain email required (e.g. name@company.com or tpo@college.edu). Personal @gmail.com / @yahoo.com addresses are blocked."
          : "Students can sign up or sign in with any valid email address (Gmail, Outlook, college email, etc.)."}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3">
        <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={emailPlaceholder} className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars)" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        {isOrgRole && (
          <>
            <input required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Organization / College name" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
            <input value={orgWebsite} onChange={(e) => setOrgWebsite(e.target.value)} placeholder="Official website (https://...)" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
          </>
        )}
        <label className="flex items-start gap-2 text-xs text-[var(--mastry-muted)]">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5" />
          <span>I accept the <Link href="/privacy" className="underline text-[#075BCC]">Privacy Policy (DPDP)</Link> and <Link href="/terms" className="underline text-[#075BCC]">Terms</Link>.</span>
        </label>
        {err && <p className="rounded-xl bg-[#D34E5B]/10 px-3 py-2 text-xs text-[#D34E5B]">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white hover:bg-[#071B4B]">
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
        Already registered? <Link href="/login" className="font-semibold text-[#075BCC]">Sign in</Link>
      </p>
    </div>
  );
}
