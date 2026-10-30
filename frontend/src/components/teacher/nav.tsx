import Link from "next/link";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

export function TeacherNav({ name }: { name: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
        <div className="shrink-0">
          <Link className="text-lg font-bold text-slate-950" href="/teacher">
            Quizora
          </Link>
          <p className="text-xs text-slate-500">Teacher workspace</p>
        </div>
        <nav className="flex items-center gap-5 text-sm font-medium text-slate-600">
          <Link className="hover:text-blue-600" href="/teacher">
            Overview
          </Link>
          <Link className="hover:text-blue-600" href="/teacher/upload-mcqs">
            Upload MCQs
          </Link>
          <Link className="hover:text-blue-600" href="/teacher/mcqs">
            Uploaded MCQs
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
