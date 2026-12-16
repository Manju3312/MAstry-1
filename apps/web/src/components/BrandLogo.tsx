export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="url(#mastryGrad)" />
        <path d="M8.5 24.5V11.5L14.5 18.5L20.5 11.5V24.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M23.5 18.5L26 21L30 14.5" stroke="#DFF2FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <defs>
          <linearGradient id="mastryGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#071B4B" />
            <stop offset="0.55" stopColor="#075BCC" />
            <stop offset="1" stopColor="#079BEA" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-[var(--mastry-navy)] dark:text-white">
            MAstry<sup className="text-[10px] font-bold text-[#079BEA]">™</sup>
          </span>
          <span className="text-[9px] font-semibold tracking-wider text-[var(--mastry-muted)]">
            LEARN • SKILL • APPLY • GET HIRED
          </span>
        </span>
      )}
    </span>
  );
}
