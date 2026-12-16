import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Help Center" };
export default function HelpPage() {
  return (
    <MarketingSectionPage
      eyebrow="Help Center"
      title="How Can We Help?"
      subtitle="Quick guides for students, recruiters, and college administrators."
      cards={[
        { title: "Student Onboarding", body: "Sign up, verify email OTP (123456 in dev), upload your default resume, and try AI Career Agent." },
        { title: "Employer Verification", body: "Request access with your official work email; platform admin reviews and activates your org." },
        { title: "Need Direct Support?", body: "Submit a support ticket on our Contact page and our team will respond." },
      ]}
      ctaLabel="Open Support Form"
      ctaHref="/contact"
    />
  );
}
