import Image from "next/image";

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
      <span className="inline-flex shrink-0 items-center justify-center dark:rounded-xl dark:bg-white/95 dark:p-1">
        <Image
          src="/brand/mastry-mark.png"
          alt="MAstry mark"
          width={40}
          height={40}
          unoptimized
          priority
          className="h-9 w-9 object-contain sm:h-10 sm:w-10"
        />
      </span>

      {!compact && (
        <span className="inline-flex items-center gap-2.5">
          <span className="h-8 w-[1.25px] bg-[#071B4B]/75 dark:bg-white/35" aria-hidden="true" />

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
