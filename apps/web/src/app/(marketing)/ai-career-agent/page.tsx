import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "AI Career Agent" };

export default function AiCareerAgentPage() {
  return (
    <MarketingSectionPage
      eyebrow="LangGraph AI Agent"
      title="Controlled, Human-Approved AI Career Automation"
      subtitle="From default resume parsing to verified job submission — every step is logged and approved by you."
      cards={[
        { title: "Profile & Resume Analysis", body: "Checks readiness, parses your default resume, and extracts verified skills and education facts." },
        { title: "Eligibility & Match Scoring", body: "Validates degree, graduation year, CGPA, and computes transparent ATS compatibility scores." },
        { title: "Tailoring & Human Approval", body: "Builds job-specific resume versions and application answers, pausing for your explicit approval before submitting." },
      ]}
      ctaLabel="Open AI Career Agent"
      ctaHref="/dashboard/ai-agent"
    />
  );
}
