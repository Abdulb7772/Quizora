import Image from "next/image";
import Link from "next/link";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

export function StudentNav({
  name,
  schoolName,
  logoUrl,
}: {
  name: string;
  schoolName: string;
  logoUrl?: string;
}) {
  return (
    <header className="border-b border-white/10 bg-slate-950/40 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link className="flex min-w-0 shrink items-center gap-3" href="/student">
          <span className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 sm:w-20">
          <Image
            alt={`${schoolName} logo`}
            className="h-full w-full object-contain"
            height={40}
            priority
            src={logoUrl ?? "/logo.png"}
            unoptimized={Boolean(logoUrl)}
            width={96}
          />
          </span>
          <span className="min-w-0 border-l border-white/15 pl-3">
            <span className="block max-w-40 truncate text-sm font-semibold text-white">{schoolName}</span>
            <span className="block text-xs text-slate-400">Student workspace</span>
          </span>
        </Link>
        <nav className="flex items-center gap-3 text-sm font-medium text-slate-300 sm:gap-5">
          <Link className="transition hover:text-cyan-200" href="/student">
            Overview
          </Link>
          <Link className="transition hover:text-cyan-200" href="/student/tests">
            My tests
          </Link>
        </nav>
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-slate-500 sm:inline">{name}</span>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
