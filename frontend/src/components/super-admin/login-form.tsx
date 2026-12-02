"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { getSession, signIn } from "next-auth/react";
import { useState } from "react";
import * as Yup from "yup";

import { loginPasswordField } from "@/lib/validation";

const roleDestinations = {
  super_admin: "/super-admin",
  school_admin: "/school-admin",
  teacher: "/teacher",
  student: "/student",
} as const;

const inputClass =
  "w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3.5 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-white/15 focus:ring-4 focus:ring-cyan-300/10";

const staffLoginSchema = Yup.object({
  identifier: Yup.string()
    .trim()
    .test(
      "identifier",
      "Enter a valid email address or 7-digit roll number.",
      (value) => {
        if (!value) return false;
        return /^\d{7}$/.test(value) || emailPatternIsValid(value);
      },
    )
    .required("Email or roll number is required."),
  password: loginPasswordField,
});

function emailPatternIsValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

const studentLoginSchema = Yup.object({
  identifier: Yup.string()
    .trim()
    .uppercase()
    .length(7, "Roll number must contain exactly 7 digits.")
    .matches(
      /^\d{7}$/,
      "Use the 7-digit roll number shown on the student slip.",
    )
    .required("Roll number is required."),
  password: loginPasswordField,
});

type LoginValues = {
  identifier: string;
  password: string;
};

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
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 },
      );
    });
  }

  async function handleLocationRequest() {
    setPending(true);
    setError(null);

    try {
      await requestLoginLocation();
      setLocationGranted(true);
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

  return (
    <Formik<LoginValues>
      initialValues={{ identifier: "", password: "" }}
      validationSchema={studentMode ? studentLoginSchema : staffLoginSchema}
      onSubmit={async (values, { setSubmitting }) => {
        setPending(true);
        setError(null);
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
          setSubmitting(false);
          return;
        }

        const result = await signIn("credentials", {
          ...(studentMode || /^\d{7}$/.test(values.identifier.trim())
            ? { rollNumber: values.identifier.trim().toUpperCase() }
            : { email: values.identifier.trim().toLowerCase() }),
          password: values.password,
          loginLocation: JSON.stringify(loginLocation),
          redirect: false,
          callbackUrl: "/login",
        });

        if (!result || result.error) {
          setError(
            studentMode
              ? "The roll number or password is incorrect."
              : "The email or password is incorrect.",
          );
          setPending(false);
          setSubmitting(false);
          return;
        }

        const session = await getSession();
        const destination = session?.user.role
          ? roleDestinations[session.user.role]
          : null;

        if (!destination) {
          setError("Your account does not have a valid workspace role.");
          setPending(false);
          setSubmitting(false);
          return;
        }

        window.location.assign(destination);
      }}
    >
      {({ errors, touched, isSubmitting, isValid, dirty }) => (
        <Form className="flex flex-col gap-6" noValidate>
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            {studentMode ? "Roll number" : "Email or roll number"}
            <Field
              aria-invalid={touched.identifier && Boolean(errors.identifier)}
              autoComplete={studentMode ? "username" : "email"}
              className={inputClass}
              name="identifier"
              placeholder={studentMode ? "e.g. 0901111" : "you@example.com or 0901111"}
              type="text"
            />
            <ErrorMessage name="identifier">
              {(message) => (
                <span className="text-xs font-medium text-red-300" role="alert">
                  {message}
                </span>
              )}
            </ErrorMessage>
          </label>
          <p className="-mt-2 text-xs leading-5 text-slate-400">
            Location access is required to protect this workspace and record the
            approximate login coordinates.
          </p>
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            Password
            <Field
              aria-invalid={touched.password && Boolean(errors.password)}
              autoComplete="current-password"
              className={inputClass}
              name="password"
              placeholder="Enter your password"
              type="password"
            />
            <ErrorMessage name="password">
              {(message) => (
                <span className="text-xs font-medium text-red-300" role="alert">
                  {message}
                </span>
              )}
            </ErrorMessage>
          </label>
          {error && (
            <p
              className="text-sm font-semibold text-red-400"
              role="alert"
            >
              {error}
            </p>
          )}
          {!locationGranted ? (
            <button
              className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending || isSubmitting}
              onClick={() => void handleLocationRequest()}
              type="button"
            >
              {pending ? "Requesting location..." : "Allow location access"}
            </button>
          ) : null}
          <button
            className="group relative mt-1 w-full overflow-hidden rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-4 py-3.5 font-semibold text-white shadow-lg shadow-indigo-200 transition duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending || isSubmitting || (dirty && !isValid)}
            type="submit"
          >
            <span className="relative z-10">
              {pending || isSubmitting
                ? "Working..."
                : locationGranted
                  ? "Continue to workspace"
                  : "Allow location to continue"}
            </span>
            <span className="absolute inset-0 -translate-x-full bg-white/20 transition duration-500 group-hover:translate-x-0" />
          </button>
        </Form>
      )}
    </Formik>
  );
}
