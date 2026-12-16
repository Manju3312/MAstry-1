import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Careers at MAstry™" };
export default function CareersPage() {
  return (
    <MarketingSectionPage
      eyebrow="Careers"
      title="Build India's Career Operating System With Us"
      subtitle="Explore verified roles published on our marketplace."
      cards={[
        { title: "AI & LangGraph Engineering", body: "Build controlled multi-step career agents with strict human-in-the-loop guarantees." },
        { title: "Full-Stack Product", body: "Craft fast Next.js App Router and FastAPI services for millions of students." },
        { title: "Trust & Campus Partnerships", body: "Onboard verified employers and university placement cells across India." },
      ]}
      ctaLabel="Browse Open Jobs"
      ctaHref="/jobs"
    />
  );
}
