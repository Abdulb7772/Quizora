"use client";

import { signOut } from "next-auth/react";

export function SignOutButton() {
  return (
    <button
      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
      onClick={() => signOut({ callbackUrl: "/super-admin/login" })}
      type="button"
    >
      Sign out
    </button>
  );
}
