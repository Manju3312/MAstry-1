"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await apiFetch<{ message: string; development_code?: string }>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setMsg(`${res.message}${res.development_code ? ` (Dev code: ${res.development_code})` : ""}`);
  }
  return (
    <div>
      <h1 className="text-2xl font-extrabold">Forgot Password</h1>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your registered email" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2.5 text-sm" />
        {msg && <p className="text-xs text-[#075BCC]">{msg}</p>}
        <button type="submit" className="w-full rounded-xl bg-[#075BCC] py-2.5 text-sm font-bold text-white">Send Reset Code</button>
      </form>
      <Link href="/reset-password" className="mt-4 block text-center text-xs font-semibold text-[#075BCC]">Already have a code? Reset password →</Link>
    </div>
  );
}
