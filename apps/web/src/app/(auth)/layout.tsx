import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--mastry-bg)] px-4 py-10">
      <Link href="/" className="mb-6"><BrandLogo /></Link>
      <div className="w-full max-w-md rounded-3xl border border-[var(--mastry-border)] bg-[var(--mastry-card)] p-6 shadow-[var(--mastry-shadow-md)] sm:p-8">
        {children}
      </div>
      <p className="mt-6 text-xs text-[var(--mastry-muted)]">© {new Date().getFullYear()} MAstry™ · LEARN • SKILL • APPLY • GET HIRED</p>
    </div>
  );
}
