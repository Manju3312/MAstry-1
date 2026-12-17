export function BrandLogo({
  compact = false,
  subBrand,
  showTagline = true,
}: {
  compact?: boolean;
  subBrand?: string;
  showTagline?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="url(#mastryGrad)" />
        {/* Stylized graduation cap crest above crisp M */}
        <path
          d="M11 9.5L18 6.8L25 9.5L18 12.2L11 9.5Z"
          fill="#DFF2FF"
        />
        <path
          d="M9.5 25.5V14.5L15.2 20.8L20.8 14.5V25.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23.5 19.5L25.7 21.8L29.2 16"
          stroke="#7AD9FF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <defs>
          <linearGradient id="mastryGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#031B4E" />
            <stop offset="0.55" stopColor="#0056C8" />
            <stop offset="1" stopColor="#0297ED" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="flex items-baseline gap-1 text-lg font-extrabold tracking-tight text-[var(--mastry-navy)] dark:text-white">
            <span>
              MAstry<sup className="text-[10px] font-bold text-[#0297ED]">™</sup>
            </span>
            {subBrand && (
              <span className="text-sm font-bold text-[#075BCC] dark:text-[#7AD9FF]">
                {subBrand}
              </span>
            )}
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[8.5px] font-semibold tracking-wider text-[var(--mastry-muted)]">
              LEARN • SKILL • APPLY • GET HIRED
            </span>
          )}
        </span>
      )}
    </span>
  );
}
