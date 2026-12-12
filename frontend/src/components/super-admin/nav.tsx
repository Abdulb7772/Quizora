"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SignOutButton } from "@/components/super-admin/sign-out-button";
import { ActivityNotifications } from "@/components/super-admin/activity-notifications";

const links = [
  {
    label: "Dashboard",
    href: "/super-admin",
    hint: "Platform pulse",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="3" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="3" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="3" y="14" />
        <rect height="7" rx="1.5" stroke="currentColor" strokeWidth="1.7" width="7" x="14" y="14" />
      </svg>
    ),
  },
  {
    label: "School management",
    href: "/super-admin/schools",
    hint: "Onboard and govern",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Account management",
    href: "/super-admin/accounts",
    hint: "Roles and access",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path d="M16 19v-1.5a4.5 4.5 0 0 0-4.5-4.5h-3A4.5 4.5 0 0 0 4 17.5V19M20 19v-1.5a4.5 4.5 0 0 0-3.4-4.36" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
        <circle cx="10" cy="7.5" r="3.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M15.5 4.1a3.5 3.5 0 0 1 0 6.8" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Subscription management",
    href: "/super-admin/subscriptions",
    hint: "Plans and billing",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <rect height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" width="18" x="3" y="5" />
        <path d="M3 10h18M7 15h4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Support",
    href: "/super-admin/support",
    hint: "Requests and help",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    label: "Settings",
    href: "/super-admin/settings",
    hint: "Platform config",
    icon: (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
        <circle cx="9" cy="6" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="15" cy="12" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="8" cy="18" fill="#07111f" r="2" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    ),
  },
];

export function SuperAdminNav({ name }: { name: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const isActive = (href: string) =>
    href === "/super-admin" ? pathname === href : pathname.startsWith(href);

  return (
    <>
      <header className="relative z-30 border-b border-white/10 bg-slate-950/35 shadow-lg shadow-slate-950/10 backdrop-blur-xl">
        <div className="sa-header-inner flex items-center justify-between gap-2 py-3 pl-4 pr-3 transition-[padding] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-4 sm:pl-6 sm:pr-6 md:pl-16">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-controls="super-admin-drawer"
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
            <Link className="flex min-w-0 items-center gap-3" href="/super-admin">
              <span className="flex h-10 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-lg shadow-black/20">
                <Image alt="Quizora" className="h-full w-full object-contain" height={40} priority src="/logo.png" width={96} />
              </span>
              <span className="hidden border-l border-white/15 pl-3 sm:block">
                <span className="block text-sm font-semibold text-white">Platform control</span>
                <span className="block text-xs text-slate-400">Super Admin workspace</span>
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <ActivityNotifications />
            <span className="hidden max-w-40 truncate text-sm text-slate-300 lg:inline">{name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>

      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-500 md:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />

      <aside
        aria-label="Super admin navigation"
        className={`sa-drawer fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden border-r border-cyan-300/20 bg-[#07111f] transition-[width,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "w-60 translate-x-0" : "w-12 -translate-x-full md:translate-x-0"
        }`}
        data-open={open}
        id="super-admin-drawer"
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
              aria-controls="super-admin-drawer"
              aria-expanded={open}
              aria-label={open ? "Collapse navigation" : "Expand navigation"}
              className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-300/40 hover:text-white"
              onClick={() => setOpen((value) => !value)}
              type="button"
            >
              <svg
                aria-hidden="true"
                className={`h-4 w-4 transition-transform duration-300 ${open ? "" : "rotate-180"}`}
                fill="none"
                viewBox="0 0 24 24"
              >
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
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-2 left-0 w-px transition ${
                      active ? "bg-gradient-to-b from-cyan-300 to-blue-500 shadow-[0_0_10px_#67e8f9]" : "bg-transparent"
                    }`}
                  />
                  <span className={active ? "text-cyan-300" : "text-slate-400 transition group-hover:text-cyan-200"}>
                    {link.icon}
                  </span>
                  {open ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{link.label}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-500 transition group-hover:text-slate-400">
                          {link.hint}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full transition ${
                          active ? "bg-cyan-300 shadow-[0_0_10px_#67e8f9]" : "bg-white/10 group-hover:bg-white/30"
                        }`}
                      />
                    </>
                  ) : (
                    <span className="sr-only">{link.label}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto pt-6">
            {open ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500">Signed in as</p>
                <p className="mt-1.5 truncate px-0.5 text-sm font-semibold text-white">{name}</p>
                <div className="mt-4">
                  <SignOutButton />
                </div>
              </div>
            ) : (
              <div className="flex justify-center" title={name}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-cyan-300/30 bg-cyan-300/10 text-xs font-semibold text-cyan-100">
                  {name.trim().charAt(0).toUpperCase() || "A"}
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
