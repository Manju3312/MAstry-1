import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "For Colleges & Placement Cells" };

export default function ForCollegesPage() {
  return (
    <MarketingSectionPage
      eyebrow="MAstry Campus"
      title="Modern Placement Management with Student Privacy First"
      subtitle="Coordinate placement campaigns, track readiness, and host private college communities without exposing private student resumes."
      cards={[
        { title: "Consent-Protected Student Directory", body: "Students explicitly approve institutional profile linking before TPOs view details." },
        { title: "Placement Campaigns", body: "Publish eligible branch, batch, and CGPA criteria for campus drives." },
        { title: "Analytics & Announcements", body: "Share campus notices and track placement drive metrics in real time." },
      ]}
      ctaLabel="Request Institution Access"
      ctaHref="/signup?role=institution"
    />
  );
}
