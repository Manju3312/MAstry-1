import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Frequently Asked Questions" };
export default function FaqPage() {
  return (
    <MarketingSectionPage
      eyebrow="FAQ"
      title="Frequently Asked Questions"
      subtitle="Clear answers about AI Career Agent approvals, resume tailoring, and verification."
      cards={[
        { title: "Does AI apply without my permission?", body: "Never. The LangGraph Career Agent pauses at human approval for every prepared application." },
        { title: "Does MAstry invent skills on my resume?", body: "No. Tailored resumes preserve facts from your default resume and list missing JD keywords separately." },
        { title: "How are employers verified?", body: "All employer and college access requests require official email verification and platform admin approval." },
      ]}
    />
  );
}
