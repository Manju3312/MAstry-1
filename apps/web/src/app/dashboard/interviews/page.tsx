"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { Card, LoadingBlock } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function MockInterviewsPage() {
  const [role, setRole] = useState("AI Engineer");
  const [questions, setQuestions] = useState<string[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ id: string; score: number; feedback: Record<string, string | number> } | null>(null);
  const [error, setError] = useState("");

  async function loadQuestions(targetRole: string) {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ role: string; questions: string[] }>(
        `/interviews/questions?role=${encodeURIComponent(targetRole)}`
      );
      setQuestions(data.questions);
      if (data.questions.length > 0) setSelectedQuestion(data.questions[0]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load interview prompts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuestions(role);
  }, []);

  async function submitAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedQuestion || answer.trim().length < 10) {
      setError("Please enter a substantive answer (at least 10 characters).");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const data = await apiFetch<{ id: string; score: number; feedback: Record<string, string | number> }>(
        "/interviews/sessions",
        {
          method: "POST",
          body: JSON.stringify({ target_role: role, question: selectedQuestion, answer }),
        }
      );
      setResult(data);
      setAnswer("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to evaluate interview answer.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell
      area="student"
      title="AI Mock Interviews"
      subtitle="Practice role-specific technical and behavioral answers with structured scoring."
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Target role (e.g. AI Engineer)"
            className="rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] px-3 py-2 text-sm"
          />
          <button
            onClick={() => void loadQuestions(role)}
            className="rounded-xl bg-[#075BCC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#071B4B]"
          >
            Load Questions
          </button>
        </div>
        <Link
          href="/dashboard/interviews/results"
          className="rounded-xl border border-[var(--mastry-border)] px-4 py-2 text-sm font-semibold hover:border-[#075BCC]"
        >
          Past Interview Results →
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#D34E5B]/30 bg-[#D34E5B]/10 p-3 text-sm text-[#D34E5B]">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingBlock label="Preparing interview questions..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--mastry-muted)]">
              Role Questions ({role})
            </h2>
            {questions.map((q) => (
              <button
                key={q}
                onClick={() => {
                  setSelectedQuestion(q);
                  setResult(null);
                }}
                className={`block w-full rounded-xl border p-3 text-left text-sm transition ${
                  selectedQuestion === q
                    ? "border-[#075BCC] bg-[#EFF8FF] font-semibold text-[#071B4B]"
                    : "border-[var(--mastry-border)] hover:border-[#075BCC]/50"
                }`}
              >
                {q}
              </button>
            ))}
          </Card>

          <Card className="lg:col-span-2">
            <h2 className="text-base font-bold">Your Practice Response</h2>
            <p className="mt-2 rounded-xl bg-[var(--mastry-bg)] p-3 text-sm font-medium">
              {selectedQuestion}
            </p>
            <form onSubmit={(e) => void submitAnswer(e)} className="mt-4 space-y-4">
              <textarea
                rows={7}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Describe the architecture, concrete actions you built/implemented, trade-offs, and measurable outcomes..."
                className="w-full rounded-xl border border-[var(--mastry-border)] bg-[var(--mastry-bg)] p-3 text-sm"
              />
              <button
                disabled={submitting}
                type="submit"
                className="rounded-xl bg-[#075BCC] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#071B4B] disabled:opacity-50"
              >
                {submitting ? "Evaluating Answer..." : "Submit for Scoring"}
              </button>
            </form>

            {result && (
              <div className="mt-5 rounded-xl border border-[#138A62]/30 bg-[#138A62]/10 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#138A62]">Evaluation Complete</span>
                  <span className="rounded-full bg-[#138A62] px-3 py-0.5 text-xs font-bold text-white">
                    Score: {result.score}/100
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  <li>Clarity: {String(result.feedback.clarity)}</li>
                  <li>Evidence: {String(result.feedback.evidence)}</li>
                  <li>Word count: {String(result.feedback.word_count)} words</li>
                </ul>
              </div>
            )}
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
