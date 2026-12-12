"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

const links = [
  {
    label: "Dashboard",
    href: "/teacher",
    hint: "Overview",
    icon: <><rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="3" /><rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="3" /><rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="14" /><rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="14" /></>,
  },
  {
    label: "Student scores",
    href: "/teacher/scores",
    hint: "View performance",
    icon: <><path d="M4 19V9M10 19V5M16 19v-8M22 19H2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /><path d="m4 7 6-3 6 4 6-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Attendance",
    href: "/teacher/attendance",
    hint: "Class register",
    icon: <><path d="M5 4v3M19 4v3M4 9h16M6 3h12a2 2 0 0 1 2 2v15H4V5a2 2 0 0 1 2-2Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /><path d="m8 14 2 2 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Add test/papers",
    href: "/teacher/tests",
    hint: "Test and paper setup",
    icon: <><rect height="17" rx="2" stroke="currentColor" strokeWidth="1.7" width="15" x="4.5" y="3.5" /><path d="M8 8h8M8 12h4M8 16h3M16 14v4M14 16h4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Question bank",
    href: "/teacher/mcqs",
    hint: "Uploaded MCQs",
    icon: <><path d="M6 4.5h12a2 2 0 0 1 2 2v12H8a2 2 0 0 1-2-2v-12Z" stroke="currentColor" strokeWidth="1.7" /><path d="M6 16.5a2 2 0 0 0 2 2h12M10 9h6M10 13h4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Add answers",
    href: "/teacher/answers",
    hint: "Question answers",
    icon: <><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" /><path d="m8 12 2.5 2.5L16 9" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Support",
    href: "/teacher/support",
    hint: "Get help",
    icon: <><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" /><path d="M9.5 9.5a2.7 2.7 0 1 1 4.7 1.8c-1.1 1.1-2.2 1.3-2.2 3M12 17h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /></>,
  },
  {
    label: "Settings",
    href: "/teacher/settings",
    hint: "Profile and defaults",
    icon: <><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /><circle cx="9" cy="6" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" /><circle cx="15" cy="12" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" /><circle cx="8" cy="18" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" /></>,
  },
] as const;

export function TeacherNav({
  name,
  schoolName,
  logoUrl,
}: {
  name: string;
  schoolName: string;
  logoUrl?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);
  const isActive = (href: string) => href === "/teacher" ? pathname === href : pathname.startsWith(href);

  return (
    <>
      <header className="relative z-30 border-b border-white/10 bg-slate-950/35 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 py-3 pl-4 pr-3 sm:gap-4 sm:pl-6 sm:pr-6 md:pl-16">
          <Link className="flex min-w-0 items-center gap-3" href="/teacher">
            <span className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 sm:w-20">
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
              <span className="block max-w-48 truncate text-sm font-semibold text-white">{schoolName}</span>
              <span className="block text-xs text-slate-400">Teacher workspace</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm text-slate-300 lg:inline">{name}</span>
            <button
              aria-controls="teacher-navigation"
              aria-expanded={open}
              aria-label={open ? "Close navigation" : "Open navigation"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 transition hover:border-cyan-300/40 hover:text-white md:hidden"
              onClick={() => setOpen((value) => !value)}
              type="button"
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
                {open ? (
                  <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
                )}
              </svg>
            </button>
            <SignOutButton />
          </div>
        </div>
      </header>
      <div aria-hidden="true" className={`fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity md:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setOpen(false)} />
      <aside id="teacher-navigation" className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden border-r border-cyan-300/20 bg-[#07111f] transition-[width,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "w-60 translate-x-0" : "w-12 -translate-x-full md:translate-x-0"}`} aria-label="Teacher navigation">
        <div className={`relative flex h-full flex-col ${open ? "p-5" : "p-1 pt-3"}`}>
          <div className={`flex items-center ${open ? "justify-between gap-3" : "justify-center"}`}>
            {open ? <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-cyan-200/80">Command</span> : null}
            <button aria-expanded={open} aria-label={open ? "Collapse navigation" : "Expand navigation"} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:border-cyan-300/40 hover:text-white" onClick={() => setOpen((value) => !value)} type="button">
              <span aria-hidden="true" className="text-lg">{open ? "‹" : "›"}</span>
            </button>
          </div>
          <nav className="mt-6 space-y-2.5">
          {links.map((link) => {
            const active = isActive(link.href);
            return <Link aria-current={active ? "page" : undefined} className={`group relative flex items-center rounded-lg border py-2.5 transition ${open ? "gap-2.5 px-3" : "justify-center px-0"} ${active ? "border-cyan-300/40 bg-cyan-300/10 text-white" : "border-transparent text-slate-300 hover:border-white/10 hover:bg-white/5 hover:text-white"}`} href={link.href} key={link.href} onClick={() => setOpen(false)} title={open ? undefined : link.label}><span className={`flex h-4 w-4 items-center justify-center ${active ? "text-cyan-300" : "text-slate-400 transition group-hover:text-cyan-200"}`}><svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">{link.icon}</svg></span>{open ? <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{link.label}</span><span className="mt-0.5 block truncate text-[10px] text-slate-500">{link.hint}</span></span> : <span className="sr-only">{link.label}</span>}</Link>;
          })}
          </nav>
          <div className="mt-auto pt-6">{open ? <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-[10px] uppercase tracking-[0.25em] text-slate-500">Signed in as</p><p className="mt-1 truncate text-sm font-semibold text-white">{name}</p><div className="mt-4"><SignOutButton /></div></div> : <div className="flex justify-center"><span className="flex h-9 w-9 items-center justify-center rounded-full border border-cyan-300/30 bg-cyan-300/10 text-xs font-semibold text-cyan-100">{name.trim().charAt(0).toUpperCase() || "T"}</span></div>}</div>
        </div>
      </aside>
    </>
  );
}
