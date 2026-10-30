import Image from "next/image";
import Link from "next/link";

import { LoginForm } from "@/components/super-admin/login-form";

/*
 * Tailwind only. No global CSS, no custom keyframes.
 * - Every animation is written as one complete value, e.g.
 *   animate-[spin_90s_linear_infinite], so the duration can never be reset
 *   to Tailwind's default 1s by another class.
 * - All motion is wrapped in motion-safe: and turns off for reduced-motion users.
 * - Padding/margin utilities use ! so a global reset can't pin text to corners.
 */

// Styles the inputs, labels and button inside <LoginForm />.
const formStyles = [
  "w-full",
  "[&_form]:flex [&_form]:flex-col [&_form]:gap-4",
  "[&_label]:block [&_label]:!mb-1.5 [&_label]:text-sm [&_label]:font-semibold [&_label]:text-sky-50",
  "[&_input]:block [&_input]:h-11 [&_input]:w-full [&_input]:!px-4 [&_input]:rounded-xl [&_input]:border [&_input]:border-cyan-300/30 [&_input]:bg-sky-300/10 [&_input]:text-sm [&_input]:text-white [&_input]:outline-none [&_input]:transition",
  "[&_input::placeholder]:text-slate-300/55",
  "[&_input:focus]:border-cyan-300 [&_input:focus]:bg-sky-300/20 [&_input:focus]:ring-4 [&_input:focus]:ring-cyan-300/15",
  "[&_button]:!mt-1 [&_button]:h-11 [&_button]:w-full [&_button]:!px-4 [&_button]:cursor-pointer [&_button]:rounded-xl [&_button]:bg-gradient-to-r [&_button]:from-sky-500 [&_button]:to-cyan-400 [&_button]:text-sm [&_button]:font-semibold [&_button]:text-white [&_button]:shadow-lg [&_button]:shadow-sky-500/30 [&_button]:transition",
  "[&_button:hover]:-translate-y-0.5 [&_button:hover]:brightness-110",
  "[&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-white",
  "[&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-60",
  "[&_[role=alert]]:text-sm [&_[role=alert]]:text-red-300",
].join(" ");

// Slow orbit speeds. Full class names are written out so Tailwind can find them.
const orbitSpeeds = {
  slow: {
    forward: "motion-safe:animate-[spin_90s_linear_infinite]",
    backward: "motion-safe:animate-[spin_90s_linear_infinite_reverse]",
  },
  slower: {
    forward: "motion-safe:animate-[spin_130s_linear_infinite]",
    backward: "motion-safe:animate-[spin_130s_linear_infinite_reverse]",
  },
  slowest: {
    forward: "motion-safe:animate-[spin_180s_linear_infinite]",
    backward: "motion-safe:animate-[spin_180s_linear_infinite_reverse]",
  },
} as const;

/**
 * A 3D sphere that drifts very slowly along a circular path.
 * The outer wrapper rotates; the sphere inside rotates the opposite way, so its
 * highlight stays put and it reads as floating, not spinning.
 */
function Sphere({
  anchor,
  size,
  orbit,
  speed,
  gradient,
  reverse = false,
}: {
  anchor: string;
  size: string;
  orbit: string;
  speed: keyof typeof orbitSpeeds;
  gradient: string;
  reverse?: boolean;
}) {
  const { forward, backward } = orbitSpeeds[speed];
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${anchor}`}
    >
      <div className={`relative ${orbit} ${reverse ? backward : forward}`}>
        <div
          className={`absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 ${size}`}
        >
          <div
            className={`size-full rounded-full ${reverse ? forward : backward} ${gradient}`}
          />
        </div>
      </div>
    </div>
  );
}

// Tiny glowing specks that fade in and out at different, slow rhythms.
const specks = [
  "left-[8%] top-[24%] size-1.5 motion-safe:animate-[pulse_7s_ease-in-out_infinite]",
  "left-[16%] top-[70%] size-1 motion-safe:animate-[pulse_9s_ease-in-out_-3s_infinite]",
  "left-[27%] top-[10%] size-1 motion-safe:animate-[pulse_8s_ease-in-out_-5s_infinite]",
  "left-[44%] top-[94%] size-1.5 motion-safe:animate-[pulse_10s_ease-in-out_-2s_infinite]",
  "left-[61%] top-[6%] size-1 motion-safe:animate-[pulse_7s_ease-in-out_-4s_infinite]",
  "left-[73%] top-[88%] size-1.5 motion-safe:animate-[pulse_9s_ease-in-out_-6s_infinite]",
  "left-[89%] top-[18%] size-1 motion-safe:animate-[pulse_8s_ease-in-out_-1s_infinite]",
  "left-[93%] top-[56%] size-1.5 motion-safe:animate-[pulse_11s_ease-in-out_-7s_infinite]",
];

function Logo({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex h-16 w-full items-center justify-center overflow-hidden rounded-2xl bg-white !px-6 shadow-lg shadow-black/20 sm:h-20 lg:h-24 ${className}`}
    >
      <Image
        alt="Quizora"
        className="block h-full w-auto object-contain"
        height={76}
        priority
        src="/logo.png"
        width={280}
      />
    </div>
  );
}

function StudentIllustration() {
  return (
    <svg
      aria-label="Student studying at a computer"
      className="block h-auto w-full max-w-[14rem] xl:max-w-[16rem]"
      role="img"
      viewBox="0 0 560 390"
    >
      <defs>
        <linearGradient id="desk" x1="0" x2="1">
          <stop offset="0" stopColor="#334155" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id="screen" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id="shirt" x1="0" x2="1">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <circle className="motion-safe:animate-[pulse_9s_ease-in-out_infinite]" cx="425" cy="112" fill="#67e8f9" opacity=".14" r="92" />
      <circle className="motion-safe:animate-[pulse_11s_ease-in-out_-4s_infinite]" cx="126" cy="96" fill="#38bdf8" opacity=".15" r="64" />
      <path d="M76 321h407" opacity=".3" stroke="#cbd5e1" strokeWidth="2" />
      <rect fill="url(#desk)" height="22" rx="11" width="450" x="55" y="300" />
      <path d="M88 322v44M471 322v44" opacity=".6" stroke="#475569" strokeWidth="10" />
      <rect fill="#0f172a" height="150" rx="12" width="224" x="286" y="101" />
      <rect fill="url(#screen)" height="128" rx="6" width="202" x="297" y="112" />
      <path d="M318 142h107M318 162h76M318 194h124M318 214h90" opacity=".75" stroke="#eef2ff" strokeLinecap="round" strokeWidth="8" />
      <path d="m366 252-8 48h80l-9-48" fill="#475569" />
      <rect fill="#64748b" height="10" rx="5" width="118" x="344" y="298" />
      <path d="M167 203c0-37 27-63 62-63s62 26 62 63v88H167z" fill="url(#shirt)" />
      <circle cx="229" cy="119" fill="#f7c7a5" r="37" />
      <path d="M191 115c4-33 25-54 53-47 18 4 29 17 31 39-16-10-33-16-51-15-13 1-23 8-33 23Z" fill="#172554" />
      <circle cx="216" cy="121" fill="#0f172a" r="3.5" />
      <circle cx="243" cy="121" fill="#0f172a" r="3.5" />
      <path d="M220 138c7 5 14 5 21 0" fill="none" stroke="#b45309" strokeLinecap="round" strokeWidth="3" />
      <path d="m268 222 49 48" fill="none" stroke="#f7c7a5" strokeLinecap="round" strokeWidth="22" />
      <rect fill="#e2e8f0" height="13" rx="6.5" transform="rotate(15 118 274)" width="126" x="92" y="267" />
      <rect fill="#94a3b8" height="8" rx="4" transform="rotate(15 126 278)" width="100" x="91" y="274" />
      <path d="M183 290c18-12 42-12 61 0" fill="none" stroke="#0284c7" strokeWidth="6" />
      <circle className="motion-safe:animate-[pulse_6s_ease-in-out_infinite]" cx="444" cy="61" fill="#fbbf24" r="7" />
      <circle className="motion-safe:animate-[pulse_8s_ease-in-out_-3s_infinite]" cx="472" cy="84" fill="#7dd3fc" r="5" />
    </svg>
  );
}

export function LoginPage({ studentMode = false }: { studentMode?: boolean }) {
  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[linear-gradient(160deg,#17405d_0%,#123650_45%,#0a1c36_100%)] !p-4 text-sky-50 sm:!p-8">
      {/* Aurora: a huge, soft colour sweep that turns once every two minutes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="size-[120vmax] shrink-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0%,rgba(0,229,255,0.2)_12%,transparent_28%,rgba(37,99,235,0.26)_52%,transparent_70%,rgba(20,184,166,0.2)_86%,transparent_100%)] blur-3xl motion-safe:animate-[spin_120s_linear_infinite]" />
      </div>

      {/* Sonar ripples radiating from behind the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="size-[22rem] rounded-full border border-cyan-300/25 sm:size-[32rem] lg:size-[40rem] motion-safe:animate-[ping_14s_cubic-bezier(0,0,0.2,1)_infinite]" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="size-[22rem] rounded-full border border-sky-300/20 sm:size-[32rem] lg:size-[40rem] motion-safe:animate-[ping_14s_cubic-bezier(0,0,0.2,1)_-7s_infinite]" />
      </div>

      {/* Drifting spheres */}
      <Sphere
        anchor="left-[20%] top-[8%] lg:left-[25%] lg:top-[12%]"
        gradient="bg-[radial-gradient(circle_at_30%_25%,#eaffff_0%,#38f5ff_28%,#00c8d8_62%,#0a8aa8_100%)]"
        orbit="size-12 sm:size-20 lg:size-28"
        size="size-24 sm:size-36 lg:size-52"
        speed="slow"
      />
      <Sphere
        anchor="left-[8%] top-[92%] lg:left-[18%] lg:top-[86%]"
        gradient="bg-[radial-gradient(circle_at_30%_25%,#7cc4f5_0%,#2f86d6_40%,#0a4fa0_85%,#063a7c_100%)]"
        orbit="size-12 sm:size-20 lg:size-32"
        reverse
        size="size-36 sm:size-52 lg:size-80"
        speed="slowest"
      />
      <Sphere
        anchor="left-[92%] top-[72%] lg:left-[82%] lg:top-[34%]"
        gradient="bg-[radial-gradient(circle_at_30%_25%,#a8fbff_0%,#19dcdc_40%,#0b9aaa_80%,#086d83_100%)]"
        orbit="size-10 sm:size-16 lg:size-24"
        size="size-24 sm:size-36 lg:size-52"
        speed="slower"
      />
      <Sphere
        anchor="left-[78%] top-[93%] lg:left-[76%] lg:top-[88%]"
        gradient="bg-[radial-gradient(circle_at_35%_25%,#ffffff_0%,#00f6ff_40%,#0aa0d8_100%)] shadow-[0_0_40px_rgba(0,240,255,0.55)]"
        orbit="size-8 sm:size-12 lg:size-16"
        reverse
        size="size-10 sm:size-14 lg:size-20"
        speed="slow"
      />

      {/* Glowing specks */}
      {specks.map((classes) => (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-full bg-cyan-200/80 shadow-[0_0_10px_rgba(103,232,249,0.9)] ${classes}`}
          key={classes}
        />
      ))}

      {/* Glass card: compact, see-through, fits the screen */}
      <div className="relative z-10 grid w-full max-w-sm grid-cols-1 gap-y-5 overflow-hidden rounded-[1.5rem] border border-white/25 bg-gradient-to-br from-[#3a405c]/35 to-[#1e263e]/45 !p-5 shadow-[0_24px_70px_rgba(3,12,30,0.45)] backdrop-blur-xl sm:max-w-md sm:!p-6 md:max-w-2xl md:grid-cols-[1.05fr_0.95fr] md:rounded-[1.75rem] lg:max-w-[52rem] lg:!p-7 xl:max-w-4xl 2xl:max-w-[58rem]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 hidden size-64 rounded-full border border-dashed border-white/20 md:block motion-safe:animate-[spin_90s_linear_infinite]"
        />

        {/* Logo banner, full width of the card */}
        <Logo className="relative md:col-span-2" />

        {/* Brand column (tablet and up) */}
        <section className="relative hidden flex-col gap-4 border-white/10 !pr-6 md:flex md:border-r">
          <div className="flex flex-col gap-3">
            <h2 className="text-2xl font-bold leading-tight tracking-tight text-white lg:text-3xl">
              Your next quiz
              <br />
              starts here.
            </h2>
            <p className="max-w-sm text-sm leading-6 text-slate-300">
              Pick up where you left off, track your progress, and walk into
              every exam prepared.
            </p>
          </div>
          <div className="mt-auto hidden justify-center py-2 lg:flex [@media(max-height:700px)]:!hidden">
            <StudentIllustration />
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-300">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full rounded-full bg-emerald-300 opacity-75 motion-safe:animate-[ping_3s_cubic-bezier(0,0,0.2,1)_infinite]" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-300" />
            </span>
            Secure learning workspace
          </div>
        </section>

        {/* Form column */}
        <section className="relative flex items-center justify-center md:!pl-6">
          <div className="flex w-full max-w-xs flex-col gap-5">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-cyan-300">Welcome back</p>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Sign in to Quizora
              </h1>
              <p className="text-sm leading-6 text-slate-300">
                Use your account credentials to continue to your workspace.
              </p>
            </div>

            <div className={formStyles}>
              <LoginForm studentMode={studentMode} />
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-center text-xs leading-5 text-slate-400">
                Your access and workspace are determined securely by your
                account role.
              </p>
              <Link
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20"
                href="/signup"
              >
                Sign up
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}