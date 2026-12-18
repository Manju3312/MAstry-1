import Link from "next/link";

export function BrandLogo({
  href = "/",
  compact = false,
  className = "",
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  const image = (
    <div className={`inline-flex items-center rounded-xl bg-white px-2.5 py-1 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/mastry-logo.jpg"
        alt="MAstry™ — Learn · Skill · Apply · Get Hired"
        className={compact ? "h-8 w-auto object-contain" : "h-10 w-auto object-contain sm:h-11"}
      />
    </div>
  );

  if (!href) return image;
  return (
    <Link href={href} className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#075BCC] rounded-xl">
      {image}
    </Link>
  );
}
