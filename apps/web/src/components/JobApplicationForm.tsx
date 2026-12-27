"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, Save, Upload } from "lucide-react";
import {
  apiFetch,
  type ApplicationRequirements,
  type CustomQuestionItem,
  DEFAULT_APPLICATION_REQUIREMENTS,
} from "@/lib/api";

interface PrefillResume {
  id: string;
  title: string;
  file_name: string;
  file_type: string;
  is_default: boolean;
}

interface ApplicationFormBootstrap {
  job: {
    id: string;
    title: string;
    slug: string;
    company_name: string;
  };
  application_requirements: ApplicationRequirements;
  custom_questions: CustomQuestionItem[];
  prefill: {
    personal: Record<string, string>;
    education: Record<string, string | number | null>;
    professional: Record<string, string>;
    resumes: PrefillResume[];
  };
  already_applied: boolean;
  existing_status?: string | null;
  draft?: {
    resume_id?: string | null;
    application_snapshot?: {
      personal?: Record<string, string>;
      education?: Record<string, string | number | null>;
      professional?: Record<string, string>;
    };
    answers?: Array<{
      question_id?: string | null;
      question: string;
      answer: string;
      answer_json?: unknown;
    }>;
  } | null;
}

interface Props {
  jobId: string;
  companyName: string;
  onSubmitted: (msg: string) => void;
}

export function JobApplicationForm({ jobId, companyName, onSubmitted }: Props) {
  const [loading, setLoading] = useState(true);
  const [reqs, setReqs] = useState<ApplicationRequirements>(DEFAULT_APPLICATION_REQUIREMENTS);
  const [questions, setQuestions] = useState<CustomQuestionItem[]>([]);
  const [resumes, setResumes] = useState<PrefillResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [tailoredVersion, setTailoredVersion] = useState<{
    id: string;
    title: string;
    ats_score: number;
    template_name?: string;
  } | null>(null);
  const [tailoring, setTailoring] = useState(false);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [existingStatus, setExistingStatus] = useState("");

  // Section A: Personal (NO profile_photo, NO current_location)
  const [personal, setPersonal] = useState({
    full_name: "",
    email: "",
    phone: "",
    linkedin_url: "",
    github_url: "",
    portfolio_url: "",
  });

  // Section B: Education
  const [education, setEducation] = useState({
    college_name: "",
    degree: "",
    branch: "",
    current_year: "",
    current_semester: "",
    graduation_year: "",
    cgpa: "",
    backlogs: "",
  });

  // Section C: Professional
  const [professional, setProfessional] = useState({
    experience_level: "fresher",
    previous_company: "",
    previous_role: "",
    work_experience: "",
    internship_experience: "",
    technical_skills: "",
    certifications: "",
    projects: "",
  });

  // Section D: Custom Questions (keyed by question.id or index)
  const [qAnswers, setQAnswers] = useState<Record<string, string | string[]>>({});
  const [coverNote, setCoverNote] = useState("");
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [consent, setConsent] = useState(true);

  const [previewMode, setPreviewMode] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await apiFetch<ApplicationFormBootstrap>(`/applications/jobs/${jobId}/form`);
        if (!active) return;
        setReqs(data.application_requirements || DEFAULT_APPLICATION_REQUIREMENTS);
        setQuestions(data.custom_questions || []);
        setResumes(data.prefill.resumes || []);
        setAlreadyApplied(Boolean(data.already_applied));
        setExistingStatus(data.existing_status || "");

        const draftSnap = data.draft?.application_snapshot;
        const pSrc = draftSnap?.personal || data.prefill.personal || {};
        const eSrc = draftSnap?.education || data.prefill.education || {};
        const prSrc = draftSnap?.professional || data.prefill.professional || {};

        setPersonal({
          full_name: String(pSrc.full_name || ""),
          email: String(pSrc.email || ""),
          phone: String(pSrc.phone || ""),
          linkedin_url: String(pSrc.linkedin_url || ""),
          github_url: String(pSrc.github_url || ""),
          portfolio_url: String(pSrc.portfolio_url || ""),
        });
        setEducation({
          college_name: String(eSrc.college_name || ""),
          degree: String(eSrc.degree || ""),
          branch: String(eSrc.branch || ""),
          current_year: String(eSrc.current_year || ""),
          current_semester: String(eSrc.current_semester || ""),
          graduation_year: eSrc.graduation_year ? String(eSrc.graduation_year) : "",
          cgpa: eSrc.cgpa !== null && eSrc.cgpa !== undefined ? String(eSrc.cgpa) : "",
          backlogs: String(eSrc.backlogs || ""),
        });
        setProfessional({
          experience_level: prSrc.experience_level === "experienced" ? "experienced" : "fresher",
          previous_company: String(prSrc.previous_company || ""),
          previous_role: String(prSrc.previous_role || ""),
          work_experience: String(prSrc.work_experience || ""),
          internship_experience: String(prSrc.internship_experience || ""),
          technical_skills: String(prSrc.technical_skills || ""),
          certifications: String(prSrc.certifications || ""),
          projects: String(prSrc.projects || ""),
        });

        const defaultRes =
          data.prefill.resumes.find((r) => r.id === data.draft?.resume_id) ||
          data.prefill.resumes.find((r) => r.is_default) ||
          data.prefill.resumes[0];
        if (defaultRes) setSelectedResumeId(defaultRes.id);

        if (data.draft?.answers) {
          const restored: Record<string, string | string[]> = {};
          for (const a of data.draft.answers) {
            if (a.question_id) {
              restored[a.question_id] = Array.isArray(a.answer_json)
                ? (a.answer_json as string[])
                : a.answer || "";
            } else if (a.question === "Candidate Note") {
              setCoverNote(a.answer || "");
            }
          }
          setQAnswers(restored);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load application form.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [jobId]);

  async function handlePdfUpload(file: File) {
    setError("");
    setNotice("");
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please upload a PDF resume (.pdf).");
      return;
    }
    setUploadingPdf(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await apiFetch<PrefillResume>("/resumes/upload", {
        method: "POST",
        body: form,
      });
      setResumes((prev) => [uploaded, ...prev]);
      setSelectedResumeId(uploaded.id);
      setNotice(`Uploaded "${uploaded.file_name}" and selected it for this application.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF upload failed.");
    } finally {
      setUploadingPdf(false);
    }
  }

  function buildPayload() {
    const questionAnswers = questions.map((q) => {
      const key = q.id || q.question_text;
      return {
        question_id: q.id || null,
        question_text: q.question_text,
        answer: qAnswers[key] ?? (q.question_type === "multiple_select" ? [] : ""),
      };
    });
    if (coverNote.trim()) {
      questionAnswers.push({
        question_id: null,
        question_text: "Candidate Note",
        answer: coverNote.trim(),
      });
    }
    return {
      resume_id: selectedResumeId || null,
      resume_version_id: tailoredVersion?.id || null,
      personal,
      education,
      professional,
      question_answers: questionAnswers,
      save_to_profile: saveToProfile,
      consented: consent,
    };
  }

  async function saveDraft() {
    setSavingDraft(true);
    setError("");
    setNotice("");
    try {
      await apiFetch(`/applications/jobs/${jobId}/draft`, {
        method: "PUT",
        body: JSON.stringify(buildPayload()),
      });
      setNotice("Application draft saved. You may complete and submit it when ready.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft.");
    } finally {
      setSavingDraft(false);
    }
  }

  function validateBeforePreviewOrSubmit(): string | null {
    if (!personal.full_name.trim()) return "Full Name is required.";
    if (!personal.email.trim()) return "Email Address is required.";
    if (!personal.phone.trim()) return "Mobile Number is required.";
    if (!selectedResumeId) return "Please select or upload a Resume (PDF).";

    const eduMap: Array<[keyof typeof education, string]> = [
      ["college_name", "College / University Name"],
      ["degree", "Degree"],
      ["branch", "Specialization / Branch"],
      ["current_year", "Current Academic Year"],
      ["current_semester", "Current Semester"],
      ["graduation_year", "Graduation Year"],
      ["cgpa", "CGPA / Percentage"],
      ["backlogs", "Backlogs (Yes / No)"],
    ];
    for (const [k, label] of eduMap) {
      if (reqs.education[k] === "required" && !education[k].trim()) {
        return `${label} is required for this job.`;
      }
    }

    const profMap: Array<[keyof typeof professional, string]> = [
      ["experience_level", "Fresher / Experienced"],
      ["previous_company", "Previous Company Name"],
      ["previous_role", "Previous Job Role"],
      ["work_experience", "Work Experience"],
      ["internship_experience", "Internship Experience"],
      ["technical_skills", "Technical Skills"],
      ["certifications", "Certifications"],
      ["projects", "Projects"],
    ];
    for (const [k, label] of profMap) {
      if (
        professional.experience_level === "fresher" &&
        (k === "previous_company" || k === "previous_role" || k === "work_experience")
      ) {
        continue;
      }
      if (reqs.professional[k] === "required" && !professional[k].trim()) {
        return `${label} is required for this job.`;
      }
    }

    for (const q of questions) {
      const key = q.id || q.question_text;
      const val = qAnswers[key];
      const empty = Array.isArray(val) ? val.length === 0 : !String(val || "").trim();
      if (q.is_required && empty) {
        return `Please answer the required question: "${q.question_text}"`;
      }
    }
    if (!consent) return "Please confirm consent before submitting.";
    return null;
  }

  async function submitApplication() {
    const vErr = validateBeforePreviewOrSubmit();
    if (vErr) {
      setError(vErr);
      setPreviewMode(false);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await apiFetch(`/applications/jobs/${jobId}/apply`, {
        method: "POST",
        body: JSON.stringify(buildPayload()),
      });
      setAlreadyApplied(true);
      onSubmitted(
        "Application submitted successfully. Your profile, responses, and resume have been delivered to the hiring team."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit application.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="h-48 animate-pulse rounded-2xl bg-[#F8FAFE]" />;
  }

  if (alreadyApplied) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 space-y-2">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            You have already applied to this role
            {existingStatus ? ` (Status: ${existingStatus.replace("_", " ")})` : ""}.
          </span>
        </div>
        <Link href="/dashboard/applications" className="inline-block font-bold text-[#075BCC] underline">
          Track status &amp; recruiter replies in Applications →
        </Link>
      </div>
    );
  }

  const showStd = (k: string) => reqs.standard[k] !== "hidden";
  const reqStd = (k: string) => reqs.standard[k] === "required";
  const showEdu = (k: string) => reqs.education[k] !== "hidden";
  const reqEdu = (k: string) => reqs.education[k] === "required";
  const showProf = (k: string) => reqs.professional[k] !== "hidden";
  const reqProf = (k: string) => reqs.professional[k] === "required";

  if (previewMode) {
    const chosenResume = resumes.find((r) => r.id === selectedResumeId);
    return (
      <div className="space-y-4 border-t border-[#EEF3FB] pt-4 text-xs">
        <div className="rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] p-3">
          <p className="font-extrabold text-[#061A48]">Review Application Preview</p>
          <p className="text-[11px] text-[#495A7A]">
            Verify your details before submitting to {companyName}.
          </p>
        </div>

        <div className="space-y-1.5 rounded-xl bg-[#F8FAFE] p-3">
          <p className="font-bold uppercase tracking-wider text-[10px] text-[#075BCC]">
            Personal Information
          </p>
          <p><strong>Name:</strong> {personal.full_name}</p>
          <p><strong>Email:</strong> {personal.email}</p>
          <p><strong>Mobile:</strong> {personal.phone}</p>
          <p><strong>Resume:</strong> {chosenResume ? chosenResume.file_name : "None selected"}</p>
          {personal.linkedin_url && <p><strong>LinkedIn:</strong> {personal.linkedin_url}</p>}
          {personal.github_url && <p><strong>GitHub:</strong> {personal.github_url}</p>}
          {personal.portfolio_url && <p><strong>Portfolio:</strong> {personal.portfolio_url}</p>}
        </div>

        <div className="space-y-1 rounded-xl bg-[#F8FAFE] p-3">
          <p className="font-bold uppercase tracking-wider text-[10px] text-[#075BCC]">
            Education &amp; Experience
          </p>
          {education.college_name && <p><strong>College:</strong> {education.college_name}</p>}
          {(education.degree || education.branch) && (
            <p><strong>Program:</strong> {education.degree} {education.branch}</p>
          )}
          {education.graduation_year && <p><strong>Graduation:</strong> {education.graduation_year}</p>}
          {education.cgpa && <p><strong>CGPA / %:</strong> {education.cgpa}</p>}
          {education.backlogs && <p><strong>Backlogs:</strong> {education.backlogs}</p>}
          <p><strong>Level:</strong> {professional.experience_level}</p>
          {professional.technical_skills && <p><strong>Skills:</strong> {professional.technical_skills}</p>}
        </div>

        {questions.length > 0 && (
          <div className="space-y-1.5 rounded-xl bg-[#F8FAFE] p-3">
            <p className="font-bold uppercase tracking-wider text-[10px] text-[#075BCC]">
              Job-Specific Answers
            </p>
            {questions.map((q) => {
              const val = qAnswers[q.id || q.question_text];
              const display = Array.isArray(val) ? val.join(", ") : String(val || "—");
              return (
                <div key={q.id || q.question_text}>
                  <p className="font-bold text-[#061A48]">{q.question_text}</p>
                  <p className="text-[#2C3B59]">{display}</p>
                </div>
              );
            })}
          </div>
        )}

        {error && <p className="font-semibold text-red-600">{error}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode(false)}
            className="rounded-xl border border-[#DCE6F5] bg-white py-2.5 font-bold text-[#061A48]"
          >
            ← Edit Details
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void submitApplication()}
            className="mastry-ribbon-gradient rounded-xl py-2.5 font-bold text-white disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Confirm & Submit"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 border-t border-[#EEF3FB] pt-4 text-xs">
      {/* A. Personal Information */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#075BCC]">
          A. Personal Information
        </p>
        <input
          required
          value={personal.full_name}
          onChange={(e) => setPersonal((p) => ({ ...p, full_name: e.target.value }))}
          placeholder="Full Name *"
          className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            required
            type="email"
            value={personal.email}
            onChange={(e) => setPersonal((p) => ({ ...p, email: e.target.value }))}
            placeholder="Email Address *"
            className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
          <input
            required
            value={personal.phone}
            onChange={(e) => setPersonal((p) => ({ ...p, phone: e.target.value }))}
            placeholder="Mobile Number *"
            className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
        </div>

        {/* Resume (PDF) selector + inline upload */}
        <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 space-y-2">
          <label className="block font-bold text-[#061A48]">
            Resume (PDF) <span className="text-red-500">*</span>
          </label>
          {resumes.length > 0 && (
            <select
              value={selectedResumeId}
              onChange={(e) => setSelectedResumeId(e.target.value)}
              className="w-full rounded-lg border border-[#DCE6F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#061A48]"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.file_name}){r.is_default ? " — Default" : ""}
                </option>
              ))}
            </select>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#075BCC]/30 bg-white px-3 py-1.5 text-[11px] font-bold text-[#075BCC] hover:bg-[#EFF7FF]">
              <Upload className="h-3.5 w-3.5" />
              {uploadingPdf ? "Uploading PDF..." : "Upload New PDF Resume"}
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                disabled={uploadingPdf}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePdfUpload(file);
                }}
              />
            </label>
            <button
              type="button"
              disabled={tailoring || resumes.length === 0}
              onClick={async () => {
                setTailoring(true);
                setError("");
                setNotice("");
                try {
                  const res = await apiFetch<{ id: string; title: string; ats_score: number; template_name?: string }>("/resumes/tailor", {
                    method: "POST",
                    body: JSON.stringify({
                      job_id: jobId,
                      resume_id: selectedResumeId || undefined,
                      template_name: "mastry-classic",
                    }),
                  });
                  setTailoredVersion(res);
                  setNotice(`Resume aligned to this job description (estimated ATS score: ${res.ats_score}/100). Please review prior to submission.`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Unable to optimize resume at this time. Please upload a PDF resume first.");
                } finally {
                  setTailoring(false);
                }
              }}
              className="mastry-ribbon-gradient inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
            >
              {tailoring ? "Optimizing Resume..." : "Tailor Resume to JD (ATS)"}
            </button>
          </div>
          {tailoredVersion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
              <span className="font-bold">
                Tailored Attached · ATS {tailoredVersion.ats_score}/100
              </span>
              <div className="flex items-center gap-2">
                <Link href="/ai/resumes" className="font-bold text-[#075BCC] underline">
                  Preview PDF/Word
                </Link>
                <button
                  type="button"
                  onClick={() => setTailoredVersion(null)}
                  className="font-semibold text-slate-600 hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>

        {showStd("linkedin_url") && (
          <input
            value={personal.linkedin_url}
            onChange={(e) => setPersonal((p) => ({ ...p, linkedin_url: e.target.value }))}
            placeholder={`LinkedIn Profile URL${reqStd("linkedin_url") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
        )}
        {showStd("github_url") && (
          <input
            value={personal.github_url}
            onChange={(e) => setPersonal((p) => ({ ...p, github_url: e.target.value }))}
            placeholder={`GitHub Profile URL${reqStd("github_url") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
        )}
        {showStd("portfolio_url") && (
          <input
            value={personal.portfolio_url}
            onChange={(e) => setPersonal((p) => ({ ...p, portfolio_url: e.target.value }))}
            placeholder={`Portfolio Website URL${reqStd("portfolio_url") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
        )}
      </div>

      {/* B. Educational Details */}
      <div className="space-y-2 border-t border-[#EEF3FB] pt-3">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#075BCC]">
          B. Educational Details
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {showEdu("college_name") && (
            <input
              value={education.college_name}
              onChange={(e) => setEducation((x) => ({ ...x, college_name: e.target.value }))}
              placeholder={`College / University${reqEdu("college_name") ? " *" : ""}`}
              className="sm:col-span-2 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("degree") && (
            <input
              value={education.degree}
              onChange={(e) => setEducation((x) => ({ ...x, degree: e.target.value }))}
              placeholder={`Degree${reqEdu("degree") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("branch") && (
            <input
              value={education.branch}
              onChange={(e) => setEducation((x) => ({ ...x, branch: e.target.value }))}
              placeholder={`Specialization / Branch${reqEdu("branch") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("current_year") && (
            <input
              value={education.current_year}
              onChange={(e) => setEducation((x) => ({ ...x, current_year: e.target.value }))}
              placeholder={`Academic Year${reqEdu("current_year") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("current_semester") && (
            <input
              value={education.current_semester}
              onChange={(e) => setEducation((x) => ({ ...x, current_semester: e.target.value }))}
              placeholder={`Current Semester${reqEdu("current_semester") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("graduation_year") && (
            <input
              type="number"
              value={education.graduation_year}
              onChange={(e) => setEducation((x) => ({ ...x, graduation_year: e.target.value }))}
              placeholder={`Graduation Year${reqEdu("graduation_year") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("cgpa") && (
            <input
              value={education.cgpa}
              onChange={(e) => setEducation((x) => ({ ...x, cgpa: e.target.value }))}
              placeholder={`CGPA / Percentage${reqEdu("cgpa") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showEdu("backlogs") && (
            <select
              value={education.backlogs}
              onChange={(e) => setEducation((x) => ({ ...x, backlogs: e.target.value }))}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
            >
              <option value="">Backlogs?{reqEdu("backlogs") ? " *" : " (Optional)"}</option>
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          )}
        </div>
      </div>

      {/* C. Professional Details */}
      <div className="space-y-2 border-t border-[#EEF3FB] pt-3">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#075BCC]">
          C. Professional Details
        </p>
        {showProf("experience_level") && (
          <div className="grid grid-cols-2 gap-2">
            {(["fresher", "experienced"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setProfessional((p) => ({ ...p, experience_level: lvl }))}
                className={`rounded-xl border py-2 text-xs font-bold capitalize ${
                  professional.experience_level === lvl
                    ? "border-[#075BCC] bg-[#EFF7FF] text-[#075BCC]"
                    : "border-[#DCE6F5] bg-[#F8FAFE] text-[#495A7A]"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {showProf("previous_company") && (
            <input
              value={professional.previous_company}
              onChange={(e) => setProfessional((p) => ({ ...p, previous_company: e.target.value }))}
              placeholder={`Previous Company${professional.experience_level === "fresher" ? " (Optional)" : reqProf("previous_company") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
          {showProf("previous_role") && (
            <input
              value={professional.previous_role}
              onChange={(e) => setProfessional((p) => ({ ...p, previous_role: e.target.value }))}
              placeholder={`Previous Job Role${professional.experience_level === "fresher" ? " (Optional)" : reqProf("previous_role") ? " *" : ""}`}
              className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
            />
          )}
        </div>
        {showProf("work_experience") && (
          <textarea
            rows={2}
            value={professional.work_experience}
            onChange={(e) => setProfessional((p) => ({ ...p, work_experience: e.target.value }))}
            placeholder={`Work Experience${professional.experience_level === "fresher" ? " (Optional)" : reqProf("work_experience") ? " *" : ""}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
          />
        )}
        {showProf("internship_experience") && (
          <textarea
            rows={2}
            value={professional.internship_experience}
            onChange={(e) => setProfessional((p) => ({ ...p, internship_experience: e.target.value }))}
            placeholder={`Internship Experience${reqProf("internship_experience") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
          />
        )}
        {showProf("technical_skills") && (
          <input
            value={professional.technical_skills}
            onChange={(e) => setProfessional((p) => ({ ...p, technical_skills: e.target.value }))}
            placeholder={`Technical Skills (comma separated)${reqProf("technical_skills") ? " *" : ""}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
          />
        )}
        {showProf("certifications") && (
          <textarea
            rows={2}
            value={professional.certifications}
            onChange={(e) => setProfessional((p) => ({ ...p, certifications: e.target.value }))}
            placeholder={`Certifications${reqProf("certifications") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
          />
        )}
        {showProf("projects") && (
          <textarea
            rows={2}
            value={professional.projects}
            onChange={(e) => setProfessional((p) => ({ ...p, projects: e.target.value }))}
            placeholder={`Projects${reqProf("projects") ? " *" : " (Optional)"}`}
            className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
          />
        )}
      </div>

      {/* D. Job-Specific Custom Questions */}
      {questions.length > 0 && (
        <div className="space-y-3 border-t border-[#EEF3FB] pt-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#075BCC]">
            D. Job-Specific Questions
          </p>
          {questions.map((q) => {
            const key = q.id || q.question_text;
            const current = qAnswers[key];
            return (
              <div key={key} className="space-y-1">
                <label className="block font-bold text-[#061A48]">
                  {q.question_text} {q.is_required && <span className="text-red-500">*</span>}
                </label>
                {q.question_description && (
                  <p className="text-[11px] text-[#5A6B8C]">{q.question_description}</p>
                )}
                {q.question_type === "long_answer" ? (
                  <textarea
                    rows={3}
                    value={String(current || "")}
                    onChange={(e) => setQAnswers((m) => ({ ...m, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
                  />
                ) : q.question_type === "yes_no" ? (
                  <div className="flex gap-2">
                    {["Yes", "No"].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setQAnswers((m) => ({ ...m, [key]: opt }))}
                        className={`rounded-xl border px-4 py-1.5 text-xs font-bold ${
                          String(current) === opt
                            ? "border-[#075BCC] bg-[#EFF7FF] text-[#075BCC]"
                            : "border-[#DCE6F5] bg-[#F8FAFE] text-[#495A7A]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : q.question_type === "single_select" ? (
                  <select
                    value={String(current || "")}
                    onChange={(e) => setQAnswers((m) => ({ ...m, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs font-semibold text-[#061A48]"
                  >
                    <option value="">Select an option...</option>
                    {q.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : q.question_type === "multiple_select" ? (
                  <div className="flex flex-wrap gap-2">
                    {q.options.map((opt) => {
                      const arr = Array.isArray(current) ? current : [];
                      const checked = arr.includes(opt);
                      return (
                        <label
                          key={opt}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                            checked
                              ? "border-[#075BCC] bg-[#EFF7FF] font-bold text-[#075BCC]"
                              : "border-[#DCE6F5] bg-[#F8FAFE] text-[#495A7A]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...arr, opt]
                                : arr.filter((x) => x !== opt);
                              setQAnswers((m) => ({ ...m, [key]: next }));
                            }}
                          />
                          {opt}
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type={
                      q.question_type === "number"
                        ? "number"
                        : q.question_type === "url"
                          ? "url"
                          : q.question_type === "date"
                            ? "date"
                            : "text"
                    }
                    value={String(current || "")}
                    onChange={(e) => setQAnswers((m) => ({ ...m, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] px-3 py-2 text-xs"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <div>
        <label className="block font-bold text-[#495A7A]">Additional Note (Optional)</label>
        <textarea
          rows={2}
          value={coverNote}
          onChange={(e) => setCoverNote(e.target.value)}
          placeholder="Anything else you'd like the recruiter to know..."
          className="mt-1 w-full rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-2.5 text-xs"
        />
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-[11px] text-[#495A7A]">
          <input
            type="checkbox"
            checked={saveToProfile}
            onChange={(e) => setSaveToProfile(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          Save updated contact, education, and link details back to my MHAstry profile.
        </label>
        <label className="flex items-start gap-2 text-[11px] text-[#495A7A]">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          I consent to share my application details, answers, and resume with {companyName}.
        </label>
      </div>

      {error && <p className="font-semibold text-red-600">{error}</p>}
      {notice && <p className="font-semibold text-emerald-700">{notice}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={savingDraft}
          onClick={() => void saveDraft()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F5] bg-white px-3.5 py-2.5 text-xs font-bold text-[#061A48] hover:bg-[#F8FAFE]"
        >
          <Save className="h-3.5 w-3.5" />
          {savingDraft ? "Saving..." : "Save Draft"}
        </button>
        <button
          type="button"
          onClick={() => {
            const errMsg = validateBeforePreviewOrSubmit();
            if (errMsg) {
              setError(errMsg);
              return;
            }
            setError("");
            setPreviewMode(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#075BCC]/30 bg-[#EFF7FF] px-3.5 py-2.5 text-xs font-bold text-[#075BCC] hover:bg-[#DCEBFF]"
        >
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button
          type="button"
          disabled={submitting || !consent}
          onClick={() => void submitApplication()}
          className="flex-1 rounded-xl bg-[#061A48] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#075BCC] disabled:opacity-50"
        >
          {submitting ? "Submitting..." : "Submit Application"}
        </button>
      </div>
    </div>
  );
}
