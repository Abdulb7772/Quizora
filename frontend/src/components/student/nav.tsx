import Link from "next/link";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

export function StudentNav({ name }: { name: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
        <div>
          <Link className="text-lg font-bold text-slate-950" href="/student">
            Quizora
          </Link>
          <p className="text-xs text-slate-500">Student workspace</p>
        </div>
        <nav className="flex items-center gap-5 text-sm font-medium text-slate-600">
          <Link className="hover:text-blue-600" href="/student">
            Overview
          </Link>
          <Link className="hover:text-blue-600" href="/student/tests">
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
