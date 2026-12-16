import { MarketingSectionPage } from "@/components/MarketingSectionPage";

export const metadata = { title: "Platform Features" };

export default function FeaturesPage() {
  return (
    <MarketingSectionPage
      eyebrow="Features"
      title="Nine Connected Modules. One Career Operating System."
      subtitle="Every tool shares one profile, one database, and strict verification rules."
      cards={[
        { title: "Job Discovery", body: "Full-text and semantic job matching across verified native, campus, and ATS listings." },
        { title: "AI Career Assistant", body: "Controlled 13-tool LangGraph workflow with run history, checkpoints, and approval gates." },
        { title: "Resume Builder & ATS", body: "Parse PDF/DOCX default resumes, analyze JD keywords, and compare tailored versions." },
        { title: "Automated Application Prep", body: "Draft answers and tailored resumes per job without ever submitting without consent." },
        { title: "Application Tracker", body: "Idempotent submissions with complete Application Passport event timelines." },
        { title: "Student Communities", body: "Discord-style channels, study groups, events, DMs, and server-side RBAC." },
        { title: "AI Mock Interviews", body: "Role-specific technical and behavioural practice with structured feedback." },
        { title: "Recruiter Hiring Portal", body: "Verified employer dashboards, job creation, pipeline stages, and interview scheduling." },
        { title: "Institution Portal", body: "Campus placement drives, student consent isolation, and readiness analytics." },
      ]}
    />
  );
}
