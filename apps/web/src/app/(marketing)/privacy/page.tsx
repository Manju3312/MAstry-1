import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Privacy Policy (DPDP)" };
export default function PrivacyPage() {
  return (
    <MarketingSectionPage
      eyebrow="Privacy & DPDP Compliance"
      title="Your Career Data, Under Your Control"
      subtitle="Designed for India's Digital Personal Data Protection (DPDP) Act and Rules."
      cards={[
        { title: "Explicit Consent", body: "We record consent for data processing, AI tailoring, parental consent (when applicable), and campus profile linking." },
        { title: "Private Resume Storage", body: "Resumes are stored privately and never exposed to institutions or third parties without authorization." },
        { title: "Right to Erasure", body: "Students can request account deletion at any time from Privacy Settings." },
      ]}
      ctaLabel="Manage Privacy Settings"
      ctaHref="/dashboard/settings/privacy"
    />
  );
}
