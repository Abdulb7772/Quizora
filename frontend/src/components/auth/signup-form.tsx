"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

import { signUpSuperAdmin } from "@/app/signup/actions";

const inputClass =
  "w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-white/15 focus:ring-4 focus:ring-cyan-300/10";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setPending(true);

    try {
      const result = await signUpSuperAdmin({
        name: String(data.get("name") ?? ""),
        email,
        password,
        confirmPassword: String(data.get("confirmPassword") ?? ""),
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      const login = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!login || login.error) {
        router.push("/super-admin/login");
        return;
      }

      router.push("/super-admin");
    } catch {
      setError("Could not create the account. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        Full name
        <input
          autoComplete="name"
          className={inputClass}
          maxLength={100}
          minLength={2}
          name="name"
          placeholder="e.g. Ayesha Khan"
          required
          type="text"
        />
      </label>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        Email
        <input
          autoComplete="email"
          className={inputClass}
          maxLength={254}
          name="email"
          placeholder="you@example.com"
          required
          type="email"
        />
      </label>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        Password
        <input
          autoComplete="new-password"
          className={inputClass}
          maxLength={128}
          minLength={8}
          name="password"
          placeholder="At least 8 characters"
          required
          type="password"
        />
      </label>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        Confirm password
        <input
          autoComplete="new-password"
          className={inputClass}
          maxLength={128}
          minLength={8}
          name="confirmPassword"
          placeholder="Repeat your password"
          required
          type="password"
        />
      </label>
      {error ? (
        <p
          className="rounded-xl border border-rose-300/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      <button
        className="mt-1 h-11 w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 text-sm font-semibold text-white shadow-lg shadow-sky-500/30 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Creating account..." : "Create super admin"}
      </button>
    </form>
  );
}
