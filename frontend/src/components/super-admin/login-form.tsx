"use client";

import { FormEvent, useState } from "react";
import { getSession, signIn } from "next-auth/react";

const roleDestinations = {
  super_admin: "/super-admin",
  school_admin: "/school-admin",
  teacher: "/teacher",
  student: "/student",
} as const;

export function LoginForm({ studentMode = false }: { studentMode?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [locationGranted, setLocationGranted] = useState(false);

  function requestLoginLocation() {
    return new Promise<{
      latitude: number;
      longitude: number;
      capturedAt: string;
    }>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Location services are not available in this browser."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            capturedAt: new Date().toISOString(),
          });
        },
        () => {
          reject(
            new Error(
              "Location permission is required. Allow location for this site and try again.",
            ),
          );
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 },
      );
    });
  }

  async function handleLocationRequest() {
    setPending(true);
    setError(null);

    try {
      await requestLoginLocation();
      setLocationGranted(true);
      setError(null);
    } catch (locationError) {
      setLocationGranted(false);
      setError(
        locationError instanceof Error
          ? locationError.message
          : "Location permission is required to continue.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    let loginLocation: Awaited<ReturnType<typeof requestLoginLocation>>;

    try {
      loginLocation = await requestLoginLocation();
      setLocationGranted(true);
    } catch (locationError) {
      setError(
        locationError instanceof Error
          ? locationError.message
          : "Location permission is required to continue.",
      );
      setPending(false);
      return;
    }

    const result = await signIn("credentials", {
      ...(studentMode
        ? { rollNumber: formData.get("identifier") }
        : { email: formData.get("identifier") }),
      password: formData.get("password"),
      loginLocation: JSON.stringify(loginLocation),
      redirect: false,
      callbackUrl: "/login",
    });

    if (!result || result.error) {
      setError("The email or password is incorrect.");
      setPending(false);
      return;
    }

    const session = await getSession();
    const destination = session?.user.role
      ? roleDestinations[session.user.role]
      : null;

    if (!destination) {
      setError("Your account does not have a valid workspace role.");
      setPending(false);
      return;
    }

    window.location.assign(destination);
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        {studentMode ? "Roll number" : "Email"}
        <input
          className="w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3.5 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-white/15 focus:ring-4 focus:ring-cyan-300/10"
          name="identifier"
          type={studentMode ? "text" : "email"}
          autoComplete={studentMode ? "username" : "email"}
          placeholder={studentMode ? "e.g. 09A111" : "you@example.com"}
          required
        />
      </label>
      <p className="-mt-2 text-xs leading-5 text-slate-400">
        Location access is required to protect this workspace and record the
        approximate login coordinates.
      </p>
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        Password
        <input
          className="w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3.5 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-white/15 focus:ring-4 focus:ring-cyan-300/10"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          required
        />
      </label>
      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!locationGranted ? (
        <button
          className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20"
          onClick={() => void handleLocationRequest()}
          disabled={pending}
          type="button"
        >
          {pending ? "Requesting location..." : "Allow location access"}
        </button>
      ) : null}
      <button
        className="group relative mt-1 w-full overflow-hidden rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-4 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        <span className="relative z-10">
          {pending
            ? "Working..."
            : locationGranted
              ? "Continue to workspace"
              : "Allow location to continue"}
        </span>
        <span className="absolute inset-0 -translate-x-full bg-white/20 transition duration-500 group-hover:translate-x-0" />
      </button>
    </form>
  );
}
