import Image from "next/image";
import Link from "next/link";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

export function StudentNav({ name }: { name: string }) {
  return (
    <header className="border-b border-white/10 bg-slate-950/40 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link className="flex shrink-0 items-center gap-3" href="/student">
          <Image
            alt="Quizora"
            className="h-10 w-24 rounded-xl object-contain"
            height={40}
            priority
            src="/logo.png"
            width={96}
          />
          <span className="hidden border-l border-white/15 pl-3 sm:block">
            <span className="block text-sm font-semibold text-white">Student workspace</span>
            <span className="block text-xs text-slate-400">Tests and papers</span>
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
