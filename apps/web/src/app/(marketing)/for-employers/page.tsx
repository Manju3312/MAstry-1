import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "For Employers" };

export default function ForEmployersPage() {
  return (
    <MarketingSectionPage
      eyebrow="MAstry Recruit"
      title="Hire Verified Campus & Early-Career Talent Faster"
      subtitle="Publish moderated vacancies, review ATS-matched candidates, schedule interviews, and manage your hiring pipeline."
      cards={[
        { title: "Verified Organization Trust", body: "Official email and admin verification ensure candidates trust every listing." },
        { title: "Full Hiring Pipeline", body: "Move applicants from submitted to shortlisted, assessment, interview, and selected with instant candidate notifications." },
        { title: "Team Collaboration", body: "Invite recruiters, record private candidate notes, and monitor funnel analytics." },
      ]}
      ctaLabel="Start Hiring"
      ctaHref="/signup?role=recruiter"
    />
  );
}
