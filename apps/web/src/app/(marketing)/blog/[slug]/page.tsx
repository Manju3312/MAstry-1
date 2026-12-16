import Link from "next/link";

export default async function BlogArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/blog" className="text-sm font-semibold text-[#075BCC]">← Back to Blog</Link>
      <h1 className="mt-4 text-3xl font-extrabold capitalize">{slug.replaceAll("-", " ")}</h1>
      <p className="mt-4 text-base leading-relaxed text-[var(--mastry-muted)]">
        At MAstry™, your master default resume acts as a single source of verified truth. Whenever you run the AI Career Agent or Resume Builder for a job description, MAstry matches required keywords, creates a dedicated job-specific version, and highlights gaps transparently for your review before submission.
      </p>
    </article>
  );
}
