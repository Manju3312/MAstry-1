import Link from "next/link";

const POSTS = [
  { slug: "how-to-tailor-your-default-resume-for-ats", title: "How to Tailor Your Default Resume for ATS Without Fabricating Claims", summary: "Learn how fact-preserving tailoring aligns your verified projects with job descriptions." },
  { slug: "campus-placements-and-dpdp-privacy", title: "Campus Placements & Student Privacy Under India's DPDP Rules", summary: "Why explicit consent matters before linking student profiles to institutional dashboards." },
];

export const metadata = { title: "MAstry Blog" };

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">MAstry™ Career &amp; Engineering Blog</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {POSTS.map((p) => (
          <Link key={p.slug} href={`/blog/${p.slug}`} className="rounded-2xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 hover:border-[#075BCC]">
            <h2 className="text-lg font-bold">{p.title}</h2>
            <p className="mt-2 text-sm text-[var(--mastry-muted)]">{p.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
