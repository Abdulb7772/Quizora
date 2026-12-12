"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { SignOutButton } from "@/components/super-admin/sign-out-button";

const links = [
  {
    label: "Dashboard",
    href: "/school-admin",
    hint: "School pulse",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="3" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="3" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="14" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="14" />
      </svg>
    ),
  },
  {
    label: "Classes",
    href: "/school-admin/classes",
    hint: "Academic groups",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <path d="M3 21h18M5 21V6l7-3 7 3v15M8 9h2M14 9h2M8 13h2M14 13h2M8 17h2M14 17h2" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Teachers",
    href: "/school-admin/teachers",
    hint: "People and access",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.7" />
        <path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M16 14a4.5 4.5 0 0 1 4.5 4.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Students",
    href: "/school-admin/students",
    hint: "Learners and records",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <path d="m3 9 9-5 9 5-9 5-9-5Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="M7 11.5V16c2.8 2.6 7.2 2.6 10 0v-4.5M21 9v6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "View tests",
    href: "/school-admin/tests",
    hint: "Examinations",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <rect height="17" rx="2" stroke="currentColor" strokeWidth="1.7" width="15" x="4.5" y="3.5" />
        <path d="M8 8h8M8 12h3M8 16h3M14 12l1.5 1.5L18 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Attendance",
    href: "/school-admin/attendance",
    hint: "Class reports",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <path d="M5 4v3M19 4v3M4 9h16M6 3h12a2 2 0 0 1 2 2v15H4V5a2 2 0 0 1 2-2Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
        <path d="m8 14 2 2 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Datesheet",
    href: "/school-admin/datesheet",
    hint: "Published schedule",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <rect height="17" rx="2" stroke="currentColor" strokeWidth="1.7" width="18" x="3" y="4.5" />
        <path d="M7 3v3M17 3v3M3 9h18M7 13h.01M12 13h.01M17 13h.01M7 17h.01M12 17h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Settings",
    href: "/school-admin/settings",
    hint: "School preferences",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
        <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
        <circle cx="9" cy="6" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="15" cy="12" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="8" cy="18" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    ),
  },
];

export function SchoolAdminNav({
  schoolName,
  logoUrl,
}: {
  schoolName: string;
  logoUrl?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/school-admin" ? pathname === href : pathname.startsWith(href);

  return (
    <>
      <header className="relative z-30 border-b border-white/10 bg-slate-950/35 shadow-lg shadow-slate-950/10 backdrop-blur-xl">
        <div className="school-admin-header-inner flex items-center justify-between gap-2 py-3 pl-4 pr-3 transition-[padding] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-4 sm:pl-6 sm:pr-6 md:pl-16">
          <div className="flex min-w-0 items-center gap-3">
            <Link className="flex min-w-0 items-center gap-3" href="/school-admin">
              <span className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-lg shadow-black/20 sm:w-20">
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
                <span className="block text-xs text-slate-400">School Admin workspace</span>
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <button
              aria-controls="school-admin-sidebar"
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

      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity md:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />

      <aside
        aria-label="School admin navigation"
        className={`school-admin-drawer fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden border-r border-cyan-300/20 bg-[#07111f] transition-[width,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "w-60 translate-x-0" : "w-12 -translate-x-full md:translate-x-0"
        }`}
        data-open={open}
        id="school-admin-sidebar"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(34,211,238,0.14),transparent_45%),radial-gradient(circle_at_90%_85%,rgba(99,102,241,0.16),transparent_50%)]" />
        <div aria-hidden="true" className="sa-scan" />

        <div className={`relative flex h-full flex-col ${open ? "p-5" : "p-1 pt-3"}`}>
          <div className={`flex items-center ${open ? "justify-between gap-3" : "justify-center"}`}>
            {open ? (
              <div className="flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-cyan-200/80">
                <span className="sa-pulse h-1.5 w-1.5 rounded-full bg-cyan-300" />
                Command
              </div>
            ) : null}
            <button
              aria-controls="school-admin-sidebar"
              aria-expanded={open}
              aria-label={open ? "Collapse navigation" : "Expand navigation"}
              className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-300/40 hover:text-white"
              onClick={() => setOpen((value) => !value)}
              type="button"
            >
              <svg aria-hidden="true" className={`h-4 w-4 transition-transform duration-300 ${open ? "" : "rotate-180"}`} fill="none" viewBox="0 0 24 24">
                <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </button>
          </div>

          <nav className="mt-6 space-y-2.5">
            {links.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex items-center rounded-xl border py-3.5 transition duration-300 ${
                    open ? "gap-3 px-4" : "justify-center px-0"
                  } ${
                    active
                      ? "border-cyan-300/40 bg-cyan-300/10 text-white shadow-[inset_0_0_24px_rgba(34,211,238,0.08),0_0_24px_rgba(34,211,238,0.12)]"
                      : "border-transparent text-slate-300 hover:border-white/10 hover:bg-white/5 hover:text-white"
                  }`}
                  href={link.href}
                  key={link.href}
                  onClick={() => setOpen(false)}
                  title={open ? undefined : link.label}
                >
                  <span aria-hidden="true" className={`absolute inset-y-2 left-0 w-px transition ${active ? "bg-gradient-to-b from-cyan-300 to-blue-500 shadow-[0_0_10px_#67e8f9]" : "bg-transparent"}`} />
                  <span className={`flex h-5 w-5 items-center justify-center ${active ? "text-cyan-300" : "text-slate-400 transition group-hover:text-cyan-200"}`}>
                    {link.icon}
                  </span>
                  {open ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{link.label}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-500 transition group-hover:text-slate-400">{link.hint}</span>
                      </span>
                      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full transition ${active ? "bg-cyan-300 shadow-[0_0_10px_#67e8f9]" : "bg-white/10 group-hover:bg-white/30"}`} />
                    </>
                  ) : <span className="sr-only">{link.label}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto pt-6">
            {open ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500">School</p>
                <p className="mt-1.5 truncate px-0.5 text-sm font-semibold text-white">{schoolName}</p>
                <div className="mt-4"><SignOutButton /></div>
              </div>
            ) : (
              <div className="flex justify-center" title={schoolName}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-cyan-300/30 bg-cyan-300/10 text-xs font-semibold text-cyan-100">
                  {schoolName.trim().charAt(0).toUpperCase() || "S"}
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
