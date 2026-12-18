"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { OAuthButtons } from "@/components/OAuthButtons";
import { apiFetch, setSessionToken } from "@/lib/api";
import { validateRoleEmail } from "@/lib/emailPolicy";
import { PERSONAS, personaByAccountType } from "@/lib/roles";

export default function SignupPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [accepted, setAccepted] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const persona = personaByAccountType(accountType);
  const isOrgRole = accountType !== "student";
  const emailPlaceholder = persona.emailPlaceholder;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setErr("Passwords do not match.");
      return;
    }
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
      const sp = new URLSearchParams();
      if (res.development_code) sp.set("code", res.development_code);
      if (accountType !== "student") sp.set("requested", accountType);
      const qs = sp.toString();
      router.replace(`/verify-email${qs ? `?${qs}` : ""}`);
    } catch (e: any) {
      setErr(e.message || "Signup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Create MAstry™ Account</h1>
      <p className="mt-1 text-pretty text-sm text-[var(--mastry-muted)]">
        Every account receives Student access immediately; elevated roles undergo admin verification.
      </p>

      <div className="mt-5 grid gap-2.5">
        {PERSONAS.map((p) => {
          const Icon = p.icon;
          const selected = persona.key === p.key || accountType === p.accountType;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setAccountType(p.accountType);
                setErr("");
              }}
              aria-pressed={selected}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                selected
                  ? "border-[#0056C8] bg-[#EBF2FF] dark:bg-[#132852]"
                  : "border-[var(--mastry-border)] bg-[var(--mastry-bg)] hover:border-[#0056C8]/50"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  selected
                    ? "bg-[#0056C8] text-white"
                    : "bg-[var(--mastry-light-blue)] text-[#075BCC] dark:text-[#7AD9FF]"
                }`}
              >
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-bold ${selected ? "text-[#0056C8] dark:text-[#7AD9FF]" : "text-[var(--mastry-text)]"}`}>
                  {p.label}
                </span>
                <span className="block truncate text-[11px] font-medium text-[var(--mastry-muted)]">{p.description}</span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  p.requiresOfficialEmail
                    ? "bg-[#C47A13]/10 text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300"
                    : "bg-[#138A62]/10 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
                }`}
              >
                {p.badge}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-medium ${
          isOrgRole
            ? "bg-[#C47A13]/10 text-[#C47A13] dark:bg-amber-500/15 dark:text-amber-300"
            : "bg-[#138A62]/10 text-[#138A62] dark:bg-emerald-500/15 dark:text-emerald-300"
        }`}
      >
        {isOrgRole
          ? `${persona.emailNotice} Creates a pending role request reviewed by MAstry Admin.`
          : "Students can register with any email address (Gmail, Outlook, or college email)."}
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
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#0056C8]"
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
            className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#0056C8]"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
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
                placeholder="Create password"
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 pr-9 text-sm outline-none focus:border-[#0056C8]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--mastry-muted)]"
              >
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="signup-confirm" className="mb-1 block text-xs font-semibold">Confirm password</label>
            <input
              id="signup-confirm"
              type={showPw ? "text" : "password"}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#0056C8]"
            />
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
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#0056C8]"
              />
            </div>
            <div>
              <label htmlFor="signup-web" className="mb-1 block text-xs font-semibold">Official website</label>
              <input
                id="signup-web"
                value={orgWebsite}
                onChange={(e) => setOrgWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] px-3.5 py-2 text-sm outline-none focus:border-[#0056C8]"
              />
            </div>
          </div>
        )}
        <label className="flex items-start gap-2 pt-0.5 text-xs text-[var(--mastry-muted)]">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5" />
          <span>
            I accept the <Link href="/privacy" className="text-[#0056C8] underline">Privacy Policy (DPDP)</Link> and{" "}
            <Link href="/terms" className="text-[#0056C8] underline">Terms</Link>.
          </span>
        </label>
        {err && <p className="rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 px-3 py-2 text-xs text-[#D34E5B]">{err}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[#0056C8] py-2.5 text-sm font-bold text-white transition hover:bg-[#031B4E] disabled:opacity-50"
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
        Already registered? <Link href="/login" className="font-semibold text-[#0056C8] hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
