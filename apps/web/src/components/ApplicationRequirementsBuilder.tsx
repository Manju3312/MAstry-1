"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Eye, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import type {
  ApplicationRequirements,
  CustomQuestionItem,
  QuestionType,
  RequirementMode,
} from "@/lib/api";

const STANDARD_FIELDS: Array<{ key: string; label: string; locked?: boolean }> = [
  { key: "full_name", label: "Full Name", locked: true },
  { key: "email", label: "Email Address", locked: true },
  { key: "phone", label: "Mobile Number", locked: true },
  { key: "resume", label: "Resume (PDF)", locked: true },
  { key: "linkedin_url", label: "LinkedIn Profile URL" },
  { key: "github_url", label: "GitHub Profile URL" },
  { key: "portfolio_url", label: "Portfolio Website URL" },
];

const EDUCATION_FIELDS: Array<{ key: string; label: string }> = [
  { key: "college_name", label: "College / University" },
  { key: "degree", label: "Degree" },
  { key: "branch", label: "Specialization / Branch" },
  { key: "current_year", label: "Current Academic Year" },
  { key: "current_semester", label: "Current Semester" },
  { key: "graduation_year", label: "Graduation Year" },
  { key: "cgpa", label: "CGPA / Percentage" },
  { key: "backlogs", label: "Backlogs (Yes / No)" },
];

const PROFESSIONAL_FIELDS: Array<{ key: string; label: string }> = [
  { key: "experience_level", label: "Fresher / Experienced" },
  { key: "previous_company", label: "Previous Company Name" },
  { key: "previous_role", label: "Previous Job Role" },
  { key: "work_experience", label: "Work Experience" },
  { key: "internship_experience", label: "Internship Experience" },
  { key: "technical_skills", label: "Technical Skills" },
  { key: "certifications", label: "Certifications" },
  { key: "projects", label: "Projects" },
];

const QUESTION_TYPE_LABELS: Array<{ value: QuestionType; label: string }> = [
  { value: "short_answer", label: "Short Answer" },
  { value: "long_answer", label: "Long Answer" },
  { value: "yes_no", label: "Yes / No" },
  { value: "single_select", label: "Single Select" },
  { value: "multiple_select", label: "Multiple Select" },
  { value: "number", label: "Number" },
  { value: "url", label: "URL" },
  { value: "date", label: "Date" },
];

interface Props {
  requirements: ApplicationRequirements;
  onChangeRequirements: (next: ApplicationRequirements) => void;
  questions: CustomQuestionItem[];
  onChangeQuestions: (next: CustomQuestionItem[]) => void;
}

export function ApplicationRequirementsBuilder({
  requirements,
  onChangeRequirements,
  questions,
  onChangeQuestions,
}: Props) {
  const [showPreview, setShowPreview] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftType, setDraftType] = useState<QuestionType>("short_answer");
  const [draftRequired, setDraftRequired] = useState(false);
  const [draftOptionsCsv, setDraftOptionsCsv] = useState("");
  const [qError, setQError] = useState("");

  function setFieldMode(
    section: "standard" | "education" | "professional",
    key: string,
    mode: RequirementMode
  ) {
    onChangeRequirements({
      ...requirements,
      [section]: {
        ...requirements[section],
        [key]: mode,
      },
    });
  }

  function resetDraft() {
    setEditingIdx(null);
    setDraftText("");
    setDraftDesc("");
    setDraftType("short_answer");
    setDraftRequired(false);
    setDraftOptionsCsv("");
    setQError("");
  }

  function saveQuestion() {
    const text = draftText.trim();
    if (text.length < 2) {
      setQError("Enter a question title (min 2 characters).");
      return;
    }
    const needsOpts = draftType === "single_select" || draftType === "multiple_select";
    const opts = needsOpts
      ? draftOptionsCsv
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    if (needsOpts && opts.length < 2) {
      setQError("Provide at least 2 comma-separated answer options.");
      return;
    }
    setQError("");

    if (editingIdx !== null && questions[editingIdx]) {
      const next = questions.map((q, idx) =>
        idx === editingIdx
          ? {
              ...q,
              question_text: text,
              question_description: draftDesc.trim() || null,
              question_type: draftType,
              options: opts,
              is_required: draftRequired,
            }
          : q
      );
      onChangeQuestions(next);
    } else {
      onChangeQuestions([
        ...questions,
        {
          question_text: text,
          question_description: draftDesc.trim() || null,
          question_type: draftType,
          options: opts,
          is_required: draftRequired,
          display_order: questions.length,
        },
      ]);
    }
    resetDraft();
  }

  function startEdit(idx: number) {
    const q = questions[idx];
    if (!q || q.is_locked) return;
    setEditingIdx(idx);
    setDraftText(q.question_text);
    setDraftDesc(q.question_description || "");
    setDraftType(q.question_type);
    setDraftRequired(q.is_required);
    setDraftOptionsCsv((q.options || []).join(", "));
    setQError("");
  }

  function moveQuestion(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const copy = [...questions];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    if (editingIdx === idx) setEditingIdx(target);
    else if (editingIdx === target) setEditingIdx(idx);
    onChangeQuestions(copy.map((q, i) => ({ ...q, display_order: i })));
  }

  function removeQuestion(idx: number) {
    const q = questions[idx];
    if (q?.is_locked) return;
    onChangeQuestions(
      questions.filter((_, i) => i !== idx).map((item, i) => ({ ...item, display_order: i }))
    );
    if (editingIdx === idx) resetDraft();
    else if (editingIdx !== null && editingIdx > idx) setEditingIdx(editingIdx - 1);
  }

  function renderFieldMatrix(
    title: string,
    section: "standard" | "education" | "professional",
    fields: Array<{ key: string; label: string; locked?: boolean }>
  ) {
    return (
      <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 space-y-2.5">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#061A48]">{title}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {fields.map((f) => {
            const mode = f.locked ? "required" : requirements[section][f.key] || "optional";
            return (
              <div
                key={f.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF3FB] bg-[#F8FAFE] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#061A48]">
                  {f.label}
                  {f.locked && <Lock className="ml-1 inline h-3 w-3 text-[#075BCC]" />}
                </span>
                {f.locked ? (
                  <span className="rounded-md bg-[#061A48] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    Required
                  </span>
                ) : (
                  <select
                    value={mode}
                    onChange={(e) => setFieldMode(section, f.key, e.target.value as RequirementMode)}
                    className="rounded-lg border border-[#DCE6F5] bg-white px-2 py-1 text-[11px] font-bold text-[#061A48]"
                  >
                    <option value="required">Required</option>
                    <option value="optional">Optional</option>
                    <option value="hidden">Hidden</option>
                  </select>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-[#DCE6F5] bg-[#F8FAFE] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#075BCC]">
            Application Requirements
          </h3>
          <p className="mt-0.5 text-xs text-[#5A6B8C]">
            Configure exactly which details candidates must provide. Core identity fields stay required; Profile Photo and Current Location are never collected.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#075BCC]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#075BCC] hover:bg-[#EFF7FF]"
        >
          <Eye className="h-3.5 w-3.5" /> Preview Form
        </button>
      </div>

      {renderFieldMatrix("Standard Application Fields", "standard", STANDARD_FIELDS)}
      {renderFieldMatrix("Educational Requirements", "education", EDUCATION_FIELDS)}
      {renderFieldMatrix("Professional Requirements", "professional", PROFESSIONAL_FIELDS)}

      {/* Custom Questions Builder */}
      <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#061A48]">
            Custom Questions Builder ({questions.length})
          </p>
        </div>

        {questions.length > 0 && (
          <div className="space-y-2">
            {questions.map((q, idx) => (
              <div
                key={q.id || `q-${idx}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#EEF3FB] bg-[#F8FAFE] p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#5A6B8C]">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-[#061A48]">{q.question_text}</span>
                    <span className="rounded bg-[#EFF7FF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#075BCC]">
                      {q.question_type.replace("_", " ")}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        q.is_required
                          ? "bg-red-50 text-red-700"
                          : "bg-slate-200 text-[#495A7A]"
                      }`}
                    >
                      {q.is_required ? "Required" : "Optional"}
                    </span>
                    {q.is_locked && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <Lock className="h-2.5 w-2.5" /> Locked (has answers)
                      </span>
                    )}
                  </div>
                  {q.question_description && (
                    <p className="text-[11px] text-[#5A6B8C]">{q.question_description}</p>
                  )}
                  {q.options && q.options.length > 0 && (
                    <p className="text-[11px] text-[#495A7A]">
                      Options: {q.options.join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, -1)}
                    disabled={idx === 0}
                    title="Move up"
                    className="rounded-lg p-1 text-[#5A6B8C] hover:bg-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 1)}
                    disabled={idx === questions.length - 1}
                    title="Move down"
                    className="rounded-lg p-1 text-[#5A6B8C] hover:bg-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  {!q.is_locked && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(idx)}
                        title="Edit question"
                        className="rounded-lg p-1 text-[#075BCC] hover:bg-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        title="Delete question"
                        className="rounded-lg p-1 text-red-600 hover:bg-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add / Edit Question Form */}
        <div className="rounded-xl border border-dashed border-[#C7D7EE] bg-[#F8FAFE] p-3.5 space-y-2.5">
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Question title (e.g. Are you willing to relocate?)"
              className="sm:col-span-2 rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs"
            />
            <select
              value={draftType}
              onChange={(e) => setDraftType(e.target.value as QuestionType)}
              className="rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs font-semibold text-[#061A48]"
            >
              {QUESTION_TYPE_LABELS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <input
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            placeholder="Optional helper description for candidates"
            className="w-full rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs"
          />
          {(draftType === "single_select" || draftType === "multiple_select") && (
            <input
              value={draftOptionsCsv}
              onChange={(e) => setDraftOptionsCsv(e.target.value)}
              placeholder="Answer options separated by commas (e.g. Immediate, 15 Days, 30 Days)"
              className="w-full rounded-xl border border-[#DCE6F5] bg-white px-3 py-2 text-xs"
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#061A48]">
              <input
                type="checkbox"
                checked={draftRequired}
                onChange={(e) => setDraftRequired(e.target.checked)}
                className="rounded border-slate-300"
              />
              Required question
            </label>
            <div className="flex gap-2">
              {editingIdx !== null && (
                <button
                  type="button"
                  onClick={resetDraft}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={saveQuestion}
                className="inline-flex items-center gap-1 rounded-xl bg-[#061A48] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#075BCC]"
              >
                <Plus className="h-3.5 w-3.5" />
                {editingIdx !== null ? "Update Question" : "Add Question"}
              </button>
            </div>
          </div>
          {qError && <p className="text-xs font-semibold text-red-600">{qError}</p>}
        </div>
      </div>

      {/* Live Form Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#061A48]/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEF3FB] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#061A48]">
                  Candidate Application Form Preview
                </h3>
                <p className="text-xs text-[#5A6B8C]">
                  This is how students will see the form when they click Apply Now.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-xl p-1.5 text-[#5A6B8C] hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {(
              [
                ["A. Personal Information", "standard", STANDARD_FIELDS],
                ["B. Educational Details", "education", EDUCATION_FIELDS],
                ["C. Professional Details", "professional", PROFESSIONAL_FIELDS],
              ] as const
            ).map(([label, section, fields]) => {
              const visible = fields.filter((f) => requirements[section][f.key] !== "hidden");
              if (visible.length === 0) return null;
              return (
                <div key={section} className="space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#075BCC]">
                    {label}
                  </p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {visible.map((f) => (
                      <div
                        key={f.key}
                        className="rounded-lg border border-[#EEF3FB] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
                      >
                        {f.label}{" "}
                        {requirements[section][f.key] === "required" && (
                          <span className="text-red-500">*</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {questions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#075BCC]">
                  D. Job-Specific Questions
                </p>
                {questions.map((q, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#EEF3FB] bg-[#F8FAFE] px-3 py-2 text-xs"
                  >
                    <p className="font-bold text-[#061A48]">
                      {q.question_text} {q.is_required && <span className="text-red-500">*</span>}
                    </p>
                    <p className="text-[11px] text-[#5A6B8C]">
                      Type: {q.question_type.replace("_", " ")}
                      {q.options?.length ? ` · Options: ${q.options.join(", ")}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
