"use client";

import { useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function ContactPage() {
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus("Sending...");
    try {
      await apiFetch("/api/v1/support/tickets", {
        method: "POST",
        body: JSON.stringify({ email, subject, message }),
      });
      setStatus("Ticket submitted! Our support team will reply via email.");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err: any) {
      setStatus(err.message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">Contact &amp; Support</h1>
      <p className="mt-1 text-sm text-[var(--mastry-muted)]">Send a support request directly to the MAstry™ team.</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        <textarea required rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How can we help?" className="w-full rounded-xl border border-[var(--mastry-border)] px-3 py-2 text-sm" />
        {status && <p className="text-sm font-medium text-[#075BCC]">{status}</p>}
        <button type="submit" className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white">Submit Support Ticket</button>
      </form>
    </div>
  );
}
