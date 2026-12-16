import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "About MAstry™" };

export default function AboutPage() {
  return (
    <MarketingSectionPage
      eyebrow="About MAstry™"
      title="India's AI Career, Recruitment & Student Community Ecosystem"
      subtitle="LEARN • SKILL • APPLY • GET HIRED — Built to connect college students, fresh graduates, verified employers, and placement cells on one transparent platform."
      cards={[
        { title: "Our Mission", body: "Give every student structured career readiness, truthful AI resume tailoring, and direct access to verified jobs." },
        { title: "Our Vision", body: "Eliminate fake job listings, opaque hiring black-boxes, and fragmented career tools across India." },
        { title: "Product Principles", body: "Human-in-the-loop AI approvals, fact-preserving resume tailoring, verified employers, and DPDP-aligned student privacy." },
      ]}
      ctaLabel="Contact Our Team"
      ctaHref="/contact"
    />
  );
}
