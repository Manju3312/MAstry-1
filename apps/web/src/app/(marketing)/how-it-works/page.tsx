import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "How MAstry Works" };

export default function HowItWorksPage() {
  return (
    <MarketingSectionPage
      eyebrow="Workflow"
      title="LEARN → SKILL → DISCOVER → TAILOR → APPLY → GET HIRED"
      subtitle="A transparent end-to-end flow for both students and verified recruiters."
      cards={[
        { title: "1. Learn & Skill", body: "Build skills with career roadmaps, peer study channels, and role-specific mock interviews." },
        { title: "2. Discover & Match", body: "Search verified full-time, internship, and campus opportunities filtered by eligibility." },
        { title: "3. Tailor & Approve", body: "Upload your default resume once; the LangGraph AI Career Agent tailors each version and waits for your approval." },
      ]}
    />
  );
}
