import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Terms of Service" };
export default function TermsPage() {
  return (
    <MarketingSectionPage
      eyebrow="Terms"
      title="MAstry™ Terms of Service"
      subtitle="Platform usage rules for students, verified employers, and institutions."
      cards={[
        { title: "Truthful Credentials", body: "Users must submit accurate academic and career facts; MAstry prohibits fabricated claims." },
        { title: "Verified Opportunities", body: "Employers may not request fees from candidates or post misleading vacancies." },
        { title: "Authorized Automation", body: "Automated scraping or bypassing third-party security controls is strictly prohibited." },
      ]}
    />
  );
}
