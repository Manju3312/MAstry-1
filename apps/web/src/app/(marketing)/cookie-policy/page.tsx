import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Cookie Policy" };
export default function CookiePolicyPage() {
  return (
    <MarketingSectionPage
      eyebrow="Cookies"
      title="Cookie & Session Policy"
      subtitle="Essential session cookies keep your authenticated workspace secure."
      cards={[
        { title: "Essential Auth Cookies", body: "Used solely to maintain authenticated sessions and workspace permissions." },
        { title: "Theme Preference", body: "Light or dark theme preference is stored locally in your browser." },
        { title: "No Cross-Site Ad Tracking", body: "MAstry does not sell student data to third-party ad networks." },
      ]}
    />
  );
}
