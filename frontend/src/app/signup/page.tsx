import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";

import { SignupForm } from "@/components/auth/signup-form";

export const instant = false;

export default async function SignupPage() {
  await connection();

  const enabled =
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_SUPER_ADMIN_SIGNUP === "true";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(160deg,#17405d_0%,#123650_45%,#0a1c36_100%)] p-4 text-sky-50 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="size-[120vmax] shrink-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0%,rgba(0,229,255,0.18)_12%,transparent_28%,rgba(37,99,235,0.22)_52%,transparent_70%,rgba(20,184,166,0.18)_86%,transparent_100%)] blur-3xl motion-safe:animate-[spin_120s_linear_infinite]" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-[1.5rem] border border-white/25 bg-gradient-to-br from-[#3a405c]/40 to-[#1e263e]/55 p-5 shadow-[0_24px_70px_rgba(3,12,30,0.45)] backdrop-blur-xl sm:p-7">
        <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded-2xl bg-white px-6 shadow-lg shadow-black/20">
          <Image
            alt="Quizora"
            className="block h-full w-auto object-contain"
            height={76}
            priority
            src="/logo.png"
            width={280}
          />
        </div>

        <p className="mt-6 text-sm font-semibold text-cyan-300">
          Temporary setup
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Create a super admin
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          This page creates a verified super admin account and signs you in.
          Remove it before launch.
        </p>

        <div className="mt-6">
          {enabled ? (
            <SignupForm />
          ) : (
            <p className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm leading-6 text-amber-100">
              Super admin signup is disabled in production. Set
              ALLOW_SUPER_ADMIN_SIGNUP=true to enable it temporarily.
            </p>
          )}
        </div>

        <p className="mt-6 text-center text-xs leading-5 text-slate-400">
          Already have an account?{" "}
          <Link
            className="font-semibold text-cyan-300 transition hover:text-cyan-200"
            href="/super-admin/login"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
