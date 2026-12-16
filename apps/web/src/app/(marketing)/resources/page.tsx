import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Career Resources" };
export default function ResourcesPage() {
  return (
    <MarketingSectionPage
      eyebrow="Resources"
      title="Student Career Guides & Templates"
      subtitle="Actionable guides for resume structure, technical interviews, and placement readiness."
      cards={[
        { title: "Default Resume Checklist", body: "Structure Summary, Skills, Projects, and Education for fast ATS parsing." },
        { title: "Interview Preparation Guide", body: "Use structured STAR + technical trade-off examples in mock interview practice." },
        { title: "Campus Drive Readiness", body: "Keep CGPA, graduation year, and preferred locations updated in your profile." },
      ]}
    />
  );
}
