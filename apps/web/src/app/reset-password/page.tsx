"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch<{ message: string }>("/auth/reset-password", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: code.trim(),
          new_password: newPassword,
        }),
      });
      setMsg(res.message);
      setTimeout(() => router.push("/login"), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password.");
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#DCE6F5] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[#061A48]">Set a new password</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Registered email"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 text-sm"
          />
          <input
            type="text"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit reset code"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 font-mono text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-4 py-2.5 text-sm"
          />
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          {msg && <p className="text-xs font-semibold text-emerald-700">{msg}</p>}
          <button type="submit" className="mastry-ribbon-gradient w-full rounded-xl py-2.5 text-sm font-bold text-white">
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
