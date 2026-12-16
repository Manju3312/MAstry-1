"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Bot, MapPin, ShieldCheck } from "lucide-react";
import { apiFetch, getToken } from "@/lib/api";

export default function JobDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [job, setJob] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch(`/api/v1/jobs/${slug}`).then(setJob).catch((e) => setMsg(e.message));
  }, [slug]);

  async function applyDirect() {
    if (!getToken()) {
      router.push(`/login?next=${encodeURIComponent(`/jobs/${slug}`)}`);
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/applications/jobs/${job.id}/apply`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ consented: true }),
      });
      setMsg("Application submitted! Opening Application Tracker...");
      router.push("/dashboard/applications");
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!job) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-[var(--mastry-muted)]">{msg || "Loading job..."}</div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link href="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#075BCC]">
        <ArrowLeft size={15} /> Back to Jobs
      </Link>
      <div className="mt-4 rounded-3xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#138A62]/12 px-3 py-1 text-xs font-bold text-[#138A62]">
              <ShieldCheck size={13} /> Verified Employer · {job.source_name}
            </span>
            <h1 className="mt-3 text-3xl font-extrabold">{job.title}</h1>
            <p className="mt-1 text-sm text-[var(--mastry-muted)]">
              {job.company_name} · <MapPin size={13} className="inline" /> {job.city || job.country} · {job.work_mode} · {job.employment_type.replaceAll("_", " ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/ai-agent?jobId=${job.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-[#075BCC] px-4 py-2.5 text-sm font-bold text-[#075BCC] hover:bg-[#EFF8FF]">
              <Bot size={16} /> Tailor Resume with AI
            </Link>
            <button type="button" onClick={() => void applyDirect()} disabled={busy} className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#071B4B]">
              {busy ? "Submitting..." : "Apply Now"}
            </button>
          </div>
        </div>
        {msg && <p className="mt-4 rounded-xl bg-[#EFF8FF] px-4 py-2 text-sm text-[#071B4B]">{msg}</p>}

        {job.match_preview && (
          <div className="mt-6 rounded-2xl border border-[#075BCC]/20 bg-[#EFF8FF] p-4 dark:bg-[#132852]">
            <div className="text-sm font-bold text-[#075BCC]">AI Match Preview: {job.match_preview.score}/100 ({job.match_preview.label})</div>
            <div className="mt-1 text-xs text-[var(--mastry-muted)]">Matched skills: {(job.match_preview.matched_keywords || []).join(", ") || "None yet"}</div>
          </div>
        )}

        <div className="mt-6 space-y-5 text-sm">
          <div>
            <h2 className="text-base font-bold">Role Description</h2>
            <p className="mt-1 whitespace-pre-wrap text-[var(--mastry-muted)]">{job.description}</p>
          </div>
          {job.responsibilities && (
            <div>
              <h2 className="text-base font-bold">Responsibilities</h2>
              <p className="mt-1 whitespace-pre-wrap text-[var(--mastry-muted)]">{job.responsibilities}</p>
            </div>
          )}
          <div>
            <h2 className="text-base font-bold">Required Skills</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {(job.required_skills || []).map((s: string) => (
                <span key={s} className="rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-semibold text-[#075BCC]">{s}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
