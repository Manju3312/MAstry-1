"use client";

import React, { useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; development_code?: string | null }>("/auth/forgot-password", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setMsg(res.development_code ? `${res.message} (Dev OTP: ${res.development_code})` : res.message);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not send reset code.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[#061A48]">Reset password</h1>
        <p className="mt-1 text-sm text-[#5A6B8C]">
          We will send a one-time reset code to your registered email address.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 text-sm text-[#061A48]"
          />
          {msg && <p className="text-xs font-semibold text-[#075BCC]">{msg}</p>}
          <button
            type="submit"
            disabled={loading}
            className="mastry-ribbon-gradient w-full rounded-xl py-2.5 text-sm font-bold text-white"
          >
            {loading ? "Sending..." : "Send Reset Code"}
          </button>
        </form>
        <Link href="/reset-password" className="mt-4 block text-center text-xs font-bold text-[#075BCC] hover:underline">
          Already have a code? Reset password →
        </Link>
      </div>
    </div>
  );
}
