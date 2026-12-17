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
      {/* Graduation-cap M geometric brand emblem matching showcase */}
      <svg width="38" height="36" viewBox="0 0 40 38" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="mastryStrokeGrad" x1="4" y1="12" x2="36" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#031B4E" />
            <stop offset="0.52" stopColor="#0056C8" />
            <stop offset="1" stopColor="#0297ED" />
          </linearGradient>
        </defs>
        {/* Graduation cap tilted over top-left shoulder of M */}
        <path d="M2.5 9.2L10.5 5.4L18.5 9.2L10.5 13L2.5 9.2Z" fill="#031B4E" />
        <path d="M6.5 11.2V14.4C6.5 15.2 8.3 16 10.5 16C12.7 16 14.5 15.2 14.5 14.4V11.2" fill="#0056C8" />
        <path d="M17.2 9.8V14.8" stroke="#0297ED" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="17.2" cy="15.2" r="1.2" fill="#0297ED" />
        {/* Bold geometric M with right upward career arrow */}
        <path
          d="M6.5 32.5V16.8L16.5 26.8L26.2 16.5L32.8 11.5"
          stroke="url(#mastryStrokeGrad)"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M27.2 10.8L34.4 9.8L33.2 17"
          stroke="#0297ED"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M26.5 21.8V32.5"
          stroke="url(#mastryStrokeGrad)"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      </svg>

      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="flex items-baseline gap-1.5 text-[20px] font-extrabold tracking-tight text-[#031B4E] dark:text-white">
            <span>
              MAstry<sup className="ml-0.5 text-[10px] font-bold text-[#0297ED]">™</sup>
            </span>
            {subBrand && (
              <span className="text-[17px] font-bold text-[#0056C8] dark:text-[#7AD9FF]">
                {subBrand}
              </span>
            )}
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[7.8px] font-bold tracking-[0.14em] text-[#64748B] dark:text-[#9FB0CC]">
              LEARN • SKILL • APPLY • GET HIRED
            </span>
          )}
        </span>
      )}
    </span>
  );
}
