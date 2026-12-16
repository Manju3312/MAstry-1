import { MarketingSectionPage } from "@/components/MarketingSectionPage";
export const metadata = { title: "Community Guidelines" };
export default function CommunityGuidelinesPage() {
  return (
    <MarketingSectionPage
      eyebrow="Community"
      title="MAstry™ Community Guidelines"
      subtitle="Keep channels constructive, respectful, and spam-free."
      cards={[
        { title: "Respectful Peer Learning", body: "Help fellow students with honest project feedback, interview prep, and resume reviews." },
        { title: "Zero Harassment or Spam", body: "Report suspicious links, fake offers, or abusive messages directly to moderators." },
        { title: "Private Channel Integrity", body: "Private college and study-group channels enforce server-side membership checks." },
      ]}
    />
  );
}
