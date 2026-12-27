import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="Aligned with India's Digital Personal Data Protection (DPDP) Act 2023 and core GDPR privacy principles. Applies to everyone who visits or uses MHAstry."
    >
      <LegalSection id="scope" title="1. Scope & Who We Are">
        <p>
          This Privacy Policy explains how MHAstry (&ldquo;MHAstry&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;,
          &ldquo;us&rdquo;) collects, uses, stores, shares, and protects personal data for anyone who visits
          our website, creates a Student or Recruiter account, posts jobs, joins community channels, or uses
          MHAstry AI.
        </p>
        <p>
          <strong>Data Fiduciary Details:</strong> [Insert Registered Legal Entity Name, Registered Office
          Address, and Privacy Contact Email before public commercial launch.]
        </p>
      </LegalSection>

      <LegalSection id="data-collected" title="2. Personal Data We Collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Account &amp; Verification Data:</strong> Full name, email address (students may use any
            valid email; recruiters must use an official company email domain), hashed passwords or OAuth
            session tokens, optional phone number, email verification status, account role, and IP address
            recorded with consent timestamps (<code>user_consents</code>).
          </li>
          <li>
            <strong>Student Profile &amp; Academic Data:</strong> College/university, degree, branch, current
            year/semester, graduation year, CGPA/percentage, backlog status, skills, preferred roles and
            locations, education history, projects, certifications, work/internship experience, and optional
            LinkedIn, GitHub, or portfolio URLs. We intentionally do not require profile photos or live GPS
            location for standard job applications.
          </li>
          <li>
            <strong>Resumes &amp; Job Applications:</strong> Uploaded resumes (PDF/DOCX/TXT), parsed text and
            extracted facts, AI-tailored resume versions (stored separately from your original master resume),
            custom job-specific answers, cover letters, application status history, and explicit approval
            records bound to a payload integrity hash.
          </li>
          <li>
            <strong>Recruiter &amp; Organization Data:</strong> Company name, website, verification evidence,
            organization membership roles, posted job listings, application review notes, and interview logs.
          </li>
          <li>
            <strong>Community &amp; Support Data:</strong> Messages, channel memberships, event participation,
            and grievance/support tickets submitted through the platform.
          </li>
          <li>
            <strong>AI Conversations &amp; Memory:</strong> Prompts, responses, uploaded documents analyzed
            during chat, learning progress, and user-inspectable AI memory items.
          </li>
          <li>
            <strong>Technical &amp; Security Logs:</strong> Request metadata, rate-limit counters, audit logs,
            email delivery logs, and authentication events needed to keep accounts safe.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="how-we-use" title="3. How & Why We Use Personal Data">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Provide authentication, email verification, role-based access, and platform security.</li>
          <li>Match students with verified job listings and calculate transparent eligibility/relevance scores.</li>
          <li>Generate ATS-safe PDF/Word resume drafts, cover letters, mock interviews, and tutoring responses via MHAstry AI.</li>
          <li>Deliver applications and candidate snapshots to recruiters <strong>only</strong> after the student explicitly applies or approves submission.</li>
          <li>Send transactional notifications (verification codes, application confirmations, recruiter status updates, interview reminders).</li>
          <li>Prevent fraud, spam, fake job postings, and unauthorized access, and comply with applicable law.</li>
        </ul>
        <p className="font-semibold text-[#061A48]">
          We do NOT sell your personal data, run third-party advertising trackers, or share private resumes
          with recruiters for jobs you have not applied to.
        </p>
      </LegalSection>

      <LegalSection id="sharing" title="4. Third-Party Processors & Data Sharing">
        <p>
          To operate MHAstry reliably, limited data is processed by infrastructure and AI service providers
          under least-privilege access:
        </p>
        <div className="overflow-x-auto rounded-2xl border border-[#DCE6F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFE] text-[#061A48]">
              <tr>
                <th className="px-4 py-2.5 font-bold">Category</th>
                <th className="px-4 py-2.5 font-bold">Service / Provider</th>
                <th className="px-4 py-2.5 font-bold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2FA]">
              <tr>
                <td className="px-4 py-2.5 font-semibold">Database &amp; Storage</td>
                <td className="px-4 py-2.5">Supabase (PostgreSQL + Private Storage)</td>
                <td className="px-4 py-2.5">Encrypted database hosting, Row-Level Security, auth, private resume buckets.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold">AI Inference &amp; Ranking</td>
                <td className="px-4 py-2.5">Groq, Cohere, Google Gemini (and optional self-hosted MHAstry model runtime)</td>
                <td className="px-4 py-2.5">Natural-language tutoring, resume analysis, embeddings, and semantic reranking.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold">Transactional Email</td>
                <td className="px-4 py-2.5">Configured SMTP / Resend</td>
                <td className="px-4 py-2.5">Verification codes, application confirmations, and status updates.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold">Caching / Rate Limits</td>
                <td className="px-4 py-2.5">Optional Redis</td>
                <td className="px-4 py-2.5">Short-lived rate limiting and performance caching when enabled.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold">Verified Employers</td>
                <td className="px-4 py-2.5">Only the employer you apply to</td>
                <td className="px-4 py-2.5">Receives your submitted application snapshot, selected resume, and custom answers.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[#5A6B8C]">
          Please do not paste sensitive government IDs, banking numbers, passwords, or medical records into
          AI chats or community channels. API keys and service secrets are never exposed to the browser.
        </p>
      </LegalSection>

      <LegalSection id="minors" title="5. Children & Minors (Under 18)">
        <p>
          If a user indicates they are a minor (under 18 years of age under India&rsquo;s DPDP Act 2023),
          MHAstry records explicit <code>parental_consent</code> at signup. We do not perform targeted
          advertising, commercial tracking, or harmful profiling of minors. Parents or legal guardians may
          review, export, or request deletion of a minor&rsquo;s data via the{" "}
          <Link href="/grievance" className="font-semibold text-[#075BCC] underline">
            Grievance &amp; Data Requests page
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection id="security" title="6. Security Safeguards">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>HTTPS/TLS encryption in transit and private cloud storage buckets for uploaded resumes.</li>
          <li>PostgreSQL Row-Level Security (RLS) and server-side RBAC isolating student, recruiter, and admin records.</li>
          <li>Signed JWT / HttpOnly <code>sb-access-token</code> session cookies with rate limiting on login and AI routes.</li>
          <li>Strict file-type (PDF/DOCX/TXT), file-size, and filename sanitization on uploads, plus HTML escaping on rendered resume templates.</li>
          <li>Secret redaction in AI safety checks and application logs.</li>
        </ul>
      </LegalSection>

      <LegalSection id="retention" title="7. Data Retention & Deletion">
        <p>
          We retain your account data while your account remains active or as required to resolve disputes,
          preserve application audit history, prevent fraud, or comply with legal obligations. When you
          delete your account via <code>DELETE /api/v1/profiles/me</code> or request erasure via{" "}
          <Link href="/grievance" className="font-semibold text-[#075BCC] underline">
            Grievance &amp; Requests
          </Link>
          , your account is marked deleted and removed from active platform access. Individual AI
          conversations and AI memory items can also be deleted directly inside MHAstry AI.
        </p>
      </LegalSection>

      <LegalSection id="rights" title="8. Your Privacy Rights (DPDP Act 2023 & GDPR)">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Right to Access &amp; Export:</strong> Download a machine-readable JSON copy of your
            profile, resumes metadata, applications, consents, and active AI memory via{" "}
            <code>GET /api/v1/profiles/me/export</code> (also available from the{" "}
            <Link href="/grievance" className="font-semibold text-[#075BCC] underline">
              Grievance &amp; Requests
            </Link>{" "}
            page when signed in).
          </li>
          <li><strong>Right to Correction:</strong> Update inaccurate profile, education, or skill details at any time in your Student Hub.</li>
          <li><strong>Right to Erasure &amp; Withdraw Consent:</strong> Request account deletion or withdraw consent at any time.</li>
          <li><strong>Right to Grievance Redressal:</strong> Submit privacy complaints through our dedicated grievance channel.</li>
        </ul>
      </LegalSection>

      <LegalSection id="changes" title="9. Updates to This Policy">
        <p>
          We may update this Privacy Policy as MHAstry evolves. Material updates will be reflected by an
          updated version number and effective date at the top of this page and recorded for new consents.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
