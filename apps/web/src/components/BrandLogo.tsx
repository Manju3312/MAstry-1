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
      {/* Official MAstry™ Ribbon-M + Right-Peak Graduation Cap + Swoop Emblem */}
      <svg width="42" height="38" viewBox="0 0 64 58" fill="none" aria-hidden="true" className="shrink-0">
        <defs>
          <linearGradient id="mastryLeftPillar" x1="8" y1="14" x2="20" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#083B8E" />
            <stop offset="0.5" stopColor="#052668" />
            <stop offset="1" stopColor="#031642" />
          </linearGradient>
          <linearGradient id="mastryFoldShadow" x1="12" y1="18" x2="32" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#031B4E" />
            <stop offset="1" stopColor="#0B4BA6" />
          </linearGradient>
          <linearGradient id="mastryCyanRibbon" x1="22" y1="36" x2="46" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0284C7" />
            <stop offset="0.55" stopColor="#0EA5E9" />
            <stop offset="1" stopColor="#0070DF" />
          </linearGradient>
          <linearGradient id="mastryRightPillar" x1="36" y1="22" x2="48" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0068D6" />
            <stop offset="1" stopColor="#0288E8" />
          </linearGradient>
          <linearGradient id="mastrySwoosh" x1="10" y1="48" x2="58" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#043A96" />
            <stop offset="0.6" stopColor="#0066DF" />
            <stop offset="1" stopColor="#0297ED" />
          </linearGradient>
        </defs>

        {/* Left upright ribbon pillar with rounded top-left corner & angled base */}
        <path
          d="M8 20C8 16.2 11.4 13.8 14.8 15.8L18 18V47.5L8 53V20Z"
          fill="url(#mastryLeftPillar)"
        />

        {/* Downward left-to-center ribbon fold */}
        <path
          d="M12.5 15.2L30 31L26.5 39.2L11 26.2V18C11 16.2 11.6 15.5 12.5 15.2Z"
          fill="url(#mastryFoldShadow)"
        />

        {/* Upward center-to-right bright cyan fold */}
        <path
          d="M23.5 35.8L40 20.5C42.5 18.2 46 19.6 46 22.8V31L28.5 39.5C25.8 40.5 22 37.8 23.5 35.8Z"
          fill="url(#mastryCyanRibbon)"
        />

        {/* Right upright ribbon pillar extending to angled bottom */}
        <path
          d="M36.5 25.5L46 21.5V54.5L36.5 47.5V25.5Z"
          fill="url(#mastryRightPillar)"
        />

        {/* Sweeping dynamic swoosh crossing bottom-left up past right pillar */}
        <path
          d="M11 49.5C28 48 53 38.5 57.5 27.5C58.6 24.8 55.2 22.2 51.5 21.8C54.6 23.2 55.5 25.5 54 27.8C47.5 37.5 27 45.5 11 49.5Z"
          fill="url(#mastrySwoosh)"
        />

        {/* Graduation cap tilted cleanly above right M peak with tassel */}
        <g transform="translate(27, 2)">
          <path d="M2 8.5L15.5 3L29 8.5L15.5 14L2 8.5Z" fill="#071B4B" className="dark:fill-[#EBF2FF]" />
          <path d="M9.2 11.5V15.4C9.2 16.7 12 17.8 15.5 17.8C19 17.8 21.8 16.7 21.8 15.4V11.5L15.5 14.1L9.2 11.5Z" fill="#071B4B" className="dark:fill-[#EBF2FF]" />
          <line x1="26.2" y1="9.6" x2="26.2" y2="17.2" stroke="#071B4B" strokeWidth="1.3" strokeLinecap="round" className="dark:stroke-[#7AD9FF]" />
          <circle cx="26.2" cy="18.2" r="1.4" fill="#071B4B" className="dark:fill-[#7AD9FF]" />
        </g>
      </svg>

      {!compact && (
        <span className="inline-flex items-center gap-2.5">
          {/* Thin vertical divider line from official logo */}
          <span className="h-8 w-[1.25px] bg-[#071B4B]/70 dark:bg-white/35" aria-hidden="true" />

          <span className="flex flex-col leading-none">
            <span className="flex items-start gap-1">
              <span className="bg-[linear-gradient(90deg,#071B4B_0%,#071B4B_43%,#0056C8_54%,#0297ED_100%)] bg-clip-text text-[21px] font-black tracking-tight leading-none text-transparent dark:bg-[linear-gradient(90deg,#FFFFFF_0%,#FFFFFF_43%,#38BDF8_56%,#7AD9FF_100%)]">
                MAstry
              </span>
              {subBrand && (
                <span className="mt-0.5 text-[15px] font-extrabold text-[#0056C8] dark:text-[#7AD9FF]">
                  {subBrand}
                </span>
              )}
              <span className="mt-0.5 text-[8px] font-bold tracking-tight text-[#071B4B] dark:text-[#9FB0CC]">
                TM
              </span>
            </span>

            {showTagline && (
              <span className="mt-1 text-[7.5px] font-bold tracking-[0.13em] text-[#071B4B] dark:text-[#CBD5E1]">
                LEARN • SKILL • APPLY • GET HIRED
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  );
}
