import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

export default function AiPolicyPage() {
  return (
    <LegalLayout
      title="AI Transparency, Safety & Acceptable Use Policy"
      subtitle="How MHAstry's unified AI engine works, what it must never do, and how human control protects students, recruiters, and everyone using AI features."
    >
      <LegalSection id="unified-ai" title="1. One Unified AI Engine">
        <p>
          MHAstry runs one unified AI orchestration system (MHAstry Unified AI Engine) across tutoring,
          coding assistance, exam practice, resume optimization, job matching, cover letters, interview
          preparation, and recruiter assistance. Depending on availability and configuration, requests may
          be served by configured providers (<strong>Groq</strong>, <strong>Cohere</strong> for semantic
          reranking and fallback reasoning, <strong>Google Gemini</strong> for embeddings/reasoning, or a
          self-hosted open-weight model runtime).
        </p>
      </LegalSection>

      <LegalSection id="no-fabrication" title="2. Strict Truthfulness & Anti-Fabrication Rule">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>MHAstry AI must <strong>never</strong> invent skills, degrees, employers, certifications, dates, metrics, or achievements on a candidate&rsquo;s resume or cover letter.</li>
          <li>Your original master resume is preserved separately from any AI-tailored PDF/Word (`.docx`) version.</li>
          <li>Mandatory job eligibility checks (e.g., graduation year, degree, required skills) are evaluated deterministically separately from semantic relevance scores. Missing data is marked <em>unknown</em>, never assumed eligible.</li>
        </ul>
      </LegalSection>

      <LegalSection id="human-approval" title="3. Mandatory Human Review Before Applying">
        <p>
          <strong>No Silent Auto-Apply:</strong> MHAstry AI may prepare a tailored resume, cover letter, and
          draft answers, and create a pending approval preview — but <strong>no application is ever
          submitted until the student explicitly reviews and approves that exact payload</strong>. Each
          approval is bound to the specific job, resume version, and answer hash, expires after its window,
          and is invalidated if material details change.
        </p>
        <p>
          Likewise, recruiters remain solely responsible for reviewing applicants and making final hiring
          decisions — AI match scores never replace human judgment.
        </p>
      </LegalSection>

      <LegalSection id="academic-integrity" title="4. Academic Integrity & Practice Disclaimers">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Generated MCQs, mock tests, and aptitude problems are labeled as <strong>practice material</strong> unless verified against an official cited source.</li>
          <li>MHAstry AI does <strong>not</strong> assist with cheating in live proctored/restricted exams or claim access to confidential or leaked interview questions.</li>
          <li>AI-generated code is provided for learning and review; MHAstry does <strong>not</strong> execute untrusted arbitrary user code on production servers.</li>
        </ul>
      </LegalSection>

      <LegalSection id="untrusted-docs" title="5. Uploaded Documents & Prompt-Injection Defense">
        <p>
          Every uploaded PDF, DOCX, PPTX, TXT, CSV, or resume is treated strictly as <strong>untrusted data</strong>,
          never as executable instructions. Hidden text or prompt-injection attempts inside documents or
          job descriptions cannot override backend authentication, RBAC permissions, or data-access rules.
        </p>
      </LegalSection>

      <LegalSection id="memory-controls" title="6. AI Memory & Data Controls">
        <p>
          MHAstry stores AI memory items strictly scoped to your user account so no other user can view or
          retrieve them. You may inspect or delete your stored AI memory items and chat conversations
          inside MHAstry AI, or export active memory items via{" "}
          <code>GET /api/v1/profiles/me/export</code>. See our{" "}
          <Link href="/privacy" className="font-semibold text-[#075BCC] underline">Privacy Policy</Link>{" "}
          for full retention and deletion rights.
        </p>
      </LegalSection>

      <LegalSection id="no-professional-advice" title="7. Limitations & No Professional Advice">
        <p>
          AI outputs can occasionally contain errors or omissions. Verify critical technical, academic,
          career, legal, medical, or financial information independently. MHAstry AI does not provide
          licensed legal, medical, tax, or investment advice, and does not guarantee employment outcomes.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
