import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function MarketingSectionPage({
  eyebrow,
  title,
  subtitle,
  cards,
  ctaLabel = "Get Started Free",
  ctaHref = "/signup",
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  cards: Array<{ title: string; body: string }>;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <span className="inline-block rounded-full bg-[#EFF8FF] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#075BCC]">
        {eyebrow}
      </span>
      <h1 className="mt-3 text-4xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-2xl text-base text-[var(--mastry-muted)]">{subtitle}</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.title} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6">
            <h2 className="text-base font-bold">{c.title}</h2>
            <p className="mt-2 text-sm text-[var(--mastry-muted)]">{c.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-10">
        <Link href={ctaHref} className="inline-flex items-center gap-2 rounded-xl bg-[#075BCC] px-6 py-3 text-sm font-bold text-white hover:bg-[#071B4B]">
          {ctaLabel} <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
}
