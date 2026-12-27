import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

export default function CommunityGuidelinesPage() {
  return (
    <LegalLayout
      title="Community Guidelines & Moderation Policy"
      subtitle="Standards for keeping MHAstry's community channels, discussions, and events respectful, safe, honest, and genuinely helpful for everyone."
    >
      <LegalSection id="be-respectful" title="1. Respect & Constructive Collaboration">
        <p>
          MHAstry brings together students, freshers, working professionals, and recruiters. Treat every
          member with respect. Harassment, hate speech, bullying, discrimination, threats, or personal
          attacks are strictly prohibited in all channels, replies, and events.
        </p>
      </LegalSection>

      <LegalSection id="zero-scams" title="2. Zero Scams, Spam or Paid-Job Fraud">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Never post fraudulent job links, Telegram/WhatsApp &ldquo;guaranteed job&rdquo; scams, pyramid schemes, or requests for registration fees/deposits.</li>
          <li>Avoid repetitive self-promotion, phishing links, unsolicited DMs, or unrelated advertisements.</li>
          <li>Verified employers must post vacancies through the official Recruiter portal so admin verification protects candidates.</li>
        </ul>
      </LegalSection>

      <LegalSection id="integrity" title="3. Academic & Hiring Integrity">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Do <strong>not</strong> share leaked exam papers, live assessment answers, NDA-protected or confidential interview questions, or fabricated certificates.</li>
          <li>Share genuine study notes, interview prep strategies, project feedback, and publicly available learning resources responsibly.</li>
        </ul>
      </LegalSection>

      <LegalSection id="privacy-safety" title="4. Protect Personal Privacy">
        <p>
          Do not post anyone else&rsquo;s phone number, email address, home address, private resume,
          application status, government ID, or private screenshots without explicit permission. Never
          share passwords, OTPs, or API keys in community messages.
        </p>
      </LegalSection>

      <LegalSection id="enforcement" title="5. Reporting & Enforcement">
        <p>
          If you see a scam, fake job offer, leaked exam, harassment, or private-data leak, report it
          immediately through our{" "}
          <Link href="/grievance" className="font-semibold text-[#075BCC] underline">
            Grievance &amp; Safety Reporting page
          </Link>
          . Depending on severity, moderators and administrators may remove content, issue warnings,
          restrict channel access, suspend accounts, or escalate unlawful fraud to relevant authorities.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
