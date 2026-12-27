import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

export default function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="Legal agreement governing access to MHAstry for everyone — Visitors, Students, Recruiters, Employers, and Administrators."
    >
      <LegalSection id="acceptance" title="1. Acceptance of Terms">
        <p>
          By accessing or using MHAstry (website, APIs, job marketplace, community channels, resume studio,
          or MHAstry AI), you agree to these Terms of Service and our{" "}
          <Link href="/privacy" className="font-semibold text-[#075BCC] underline">Privacy Policy</Link>,{" "}
          <Link href="/ai-policy" className="font-semibold text-[#075BCC] underline">AI Policy</Link>, and{" "}
          <Link href="/community-guidelines" className="font-semibold text-[#075BCC] underline">Community Guidelines</Link>.
          If you do not agree, do not use the platform.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="2. Eligibility, Roles & Account Security">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Two Core Roles:</strong> Students/job seekers may register using any valid email address
            and must verify it. Recruiters/employers must register using an official professional company
            email domain and complete organization verification before publishing live job listings.
          </li>
          <li>
            <strong>Minors:</strong> Users under 18 require parental/guardian consent as recorded during
            signup (see{" "}
            <Link href="/privacy#minors" className="font-semibold text-[#075BCC] underline">Privacy Policy</Link>).
          </li>
          <li>
            <strong>Accurate Information:</strong> You must provide truthful identity, education, work
            experience, and organization details. Impersonating another person, college, or company is
            strictly prohibited.
          </li>
          <li>
            <strong>Account Security:</strong> Keep your login credentials and verification OTPs private.
            You are responsible for activity conducted through your account unless you promptly report
            unauthorized access.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="students" title="3. Terms for Students & Job Seekers">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>You are solely responsible for verifying every fact in your resume and job application before approving submission.</li>
          <li>Applications sent via MHAstry AI always require your explicit individual review and approval — MHAstry will not silently submit applications on your behalf.</li>
          <li>Do not submit plagiarized assessments, falsified transcripts/certificates, or malicious file uploads.</li>
        </ul>
      </LegalSection>

      <LegalSection id="recruiters" title="4. Terms for Recruiters & Employers">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Only verified organizations may publish live public vacancies. Jobs must describe real, lawful openings accurately (role, eligibility, skills, compensation where stated, and deadlines).</li>
          <li>
            <strong>Zero-Fee Protection:</strong> Recruiters must <strong>never</strong> demand upfront
            registration fees, security deposits, training payments, or bank transfers from candidates to
            apply or interview.
          </li>
          <li>
            <strong>Candidate Data Protection:</strong> Resumes and application data received through
            MHAstry may be used strictly for evaluating the candidate for the applied role and must not be
            sold, scraped, or shared with unauthorized third parties.
          </li>
          <li>
            <strong>Non-Discrimination &amp; Fair Hiring:</strong> Hiring decisions must comply with
            applicable labor and anti-discrimination laws and remain under human review.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="acceptable-use" title="5. Prohibited Conduct & Acceptable Use">
        <p>Anyone using MHAstry agrees NOT to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Post fake jobs, phishing links, pyramid schemes, malware, or unsolicited spam.</li>
          <li>Scrape, reverse-engineer, DDoS, probe, or bypass authentication, rate limits, or Row-Level Security controls.</li>
          <li>Upload content infringing copyrights, trade secrets, privacy rights, or leaked exam papers.</li>
          <li>Attempt prompt injection or abuse MHAstry AI to commit fraud, fabricate credentials, or cheat on live restricted exams.</li>
          <li>Harass, threaten, impersonate, or doxx other users.</li>
        </ul>
      </LegalSection>

      <LegalSection id="ip" title="6. Intellectual Property">
        <p>
          MHAstry&rsquo;s brand, logo, UI, software, templates, and curated platform content belong to MHAstry
          (or its licensors). You retain ownership of your original resumes, projects, portfolio items, and
          messages, granting MHAstry a limited, non-exclusive license to store, process, format (such as
          PDF/DOCX rendering), and deliver them to fulfill the services you request.
        </p>
      </LegalSection>

      <LegalSection id="disclaimers" title="7. No Employment Guarantee & Service Disclaimers">
        <p>
          MHAstry is a career, learning, and recruitment platform — <strong>we do not guarantee job offers,
          interviews, salary outcomes, exam scores, or uninterrupted availability</strong>. AI-generated
          study explanations, ATS scores, and match percentages are advisory tools and not legal, medical,
          financial, or employment guarantees. Services are provided &ldquo;as is&rdquo; and &ldquo;as
          available&rdquo; to the maximum extent permitted by law.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="8. Limitation of Liability & Indemnity">
        <p>
          To the fullest extent permitted by applicable law, MHAstry and its operators are not liable for
          indirect, incidental, special, consequential, or punitive damages, or for hiring outcomes,
          employer conduct off-platform, or losses caused by unauthorized account sharing. Users agree to
          indemnify MHAstry against third-party claims arising from their unlawful postings, fabricated
          submissions, or breach of these Terms.
        </p>
      </LegalSection>

      <LegalSection id="termination" title="9. Suspension, Termination & Enforcement">
        <p>
          We may warn, hide listings, suspend, or permanently terminate accounts that violate these Terms,
          post fraudulent roles, or endanger other users. You may close your account at any time using
          the deletion workflow described in our{" "}
          <Link href="/privacy#retention" className="font-semibold text-[#075BCC] underline">Privacy Policy</Link>.
        </p>
      </LegalSection>

      <LegalSection id="governing-law" title="10. Governing Law & Dispute Resolution">
        <p>
          These Terms are governed by the laws of India. Disputes should first be raised via our{" "}
          <Link href="/grievance" className="font-semibold text-[#075BCC] underline">
            Grievance Redressal page
          </Link>{" "}
          for good-faith resolution. Exclusive jurisdiction: courts of [Insert City, State, India — to be
          confirmed by legal counsel before public launch].
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
