"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import * as Yup from "yup";

import { signUpSuperAdmin } from "@/app/signup/actions";
import { emailField, nameField, passwordField } from "@/lib/validation";

const inputClass =
  "w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-white/15 focus:ring-4 focus:ring-cyan-300/10";

const signupSchema = Yup.object({
  name: nameField,
  email: emailField,
  password: passwordField,
  confirmPassword: Yup.string()
    .required("Confirm your password.")
    .oneOf([Yup.ref("password")], "Passwords do not match."),
});

type SignupValues = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
};

export function SignupForm() {
  const router = useRouter();

  return (
    <Formik<SignupValues>
      initialValues={{ name: "", email: "", password: "", confirmPassword: "" }}
      validationSchema={signupSchema}
      onSubmit={async (values, { setStatus, setSubmitting }) => {
        setStatus(null);

        try {
          const result = await signUpSuperAdmin(values);

          if (result.error) {
            setStatus(result.error);
            setSubmitting(false);
            return;
          }

          const login = await signIn("credentials", {
            email: values.email.trim().toLowerCase(),
            password: values.password,
            redirect: false,
          });

          if (!login || login.error) {
            router.push("/super-admin/login");
            return;
          }

          router.push("/super-admin");
        } catch {
          setStatus("Could not create the account. Try again.");
          setSubmitting(false);
        }
      }}
    >
      {({ isSubmitting, status }) => (
        <Form className="flex flex-col gap-4" noValidate>
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            Full name
            <Field
              autoComplete="name"
              className={inputClass}
              name="name"
              placeholder="e.g. Ayesha Khan"
              type="text"
            />
            <ErrorMessage name="name">
              {(message) => (
                <span className="text-xs font-medium text-red-300" role="alert">
                  {message}
                </span>
              )}
            </ErrorMessage>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            Email
            <Field
              autoComplete="email"
              className={inputClass}
              name="email"
              placeholder="you@example.com"
              type="email"
            />
            <ErrorMessage name="email">
              {(message) => (
                <span className="text-xs font-medium text-red-300" role="alert">
                  {message}
                </span>
              )}
            </ErrorMessage>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            Password
            <Field
              autoComplete="new-password"
              className={inputClass}
              name="password"
              placeholder="At least 8 characters with a letter and number"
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
          <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
            Confirm password
            <Field
              autoComplete="new-password"
              className={inputClass}
              name="confirmPassword"
              placeholder="Repeat your password"
              type="password"
            />
            <ErrorMessage name="confirmPassword">
              {(message) => (
                <span className="text-xs font-medium text-red-300" role="alert">
                  {message}
                </span>
              )}
            </ErrorMessage>
          </label>
          {status ? (
            <p
              className="rounded-xl border border-rose-300/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              role="alert"
            >
              {status}
            </p>
          ) : null}
          <button
            className="mt-1 h-11 w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 text-sm font-semibold text-white shadow-lg shadow-sky-500/30 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Creating account..." : "Create super admin"}
          </button>
        </Form>
      )}
    </Formik>
  );
}
