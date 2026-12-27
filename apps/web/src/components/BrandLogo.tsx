import Link from "next/link";

export function BrandLogo({
  href = "/",
  compact = false,
  onDark = false,
  className = "",
}: {
  href?: string;
  compact?: boolean;
  onDark?: boolean;
  className?: string;
}) {
  const image = (
    <div
      className={`inline-flex shrink-0 items-center ${
        onDark ? "rounded-xl bg-white px-3.5 py-2 shadow-md shadow-[#061A48]/20" : "bg-transparent"
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/mhastry-logo.png"
        alt="MHAstry™ — Bridging Talent & Opportunities"
        width={1753}
        height={408}
        decoding="sync"
        fetchPriority="high"
        className={
          compact
            ? "h-9 w-auto max-w-[190px] object-contain sm:h-10 sm:max-w-[215px]"
            : "h-10 w-auto max-w-[195px] object-contain sm:h-11 sm:max-w-[225px]"
        }
      />
    </div>
  );

  if (!href) return image;
  return (
    <Link
      href={href}
      className="inline-flex shrink-0 items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#075BCC]"
    >
      {image}
    </Link>
  );
}
