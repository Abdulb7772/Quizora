"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { useState } from "react";
import * as Yup from "yup";

import {
  changeTeacherPassword,
  saveTeacherProfile,
} from "@/app/(protected)/teacher/settings/actions";
import { showConfirmation, showError } from "@/lib/toast";
import { emailField, nameField, passwordField } from "@/lib/validation";

const inputClass =
  "mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none focus:border-cyan-300/60";
const buttonClass =
  "mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white disabled:opacity-60";

const profileSchema = Yup.object({
  name: nameField,
  email: emailField,
});

const passwordSchema = Yup.object({
  currentPassword: Yup.string().required("Enter your current password."),
  newPassword: passwordField.notOneOf(
    [Yup.ref("currentPassword")],
    "New password must be different from the current password.",
  ),
  confirmPassword: Yup.string()
    .required("Confirm your new password.")
    .oneOf([Yup.ref("newPassword")], "New passwords do not match."),
});

type ProfileValues = { name: string; email: string };
type PasswordValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

function TextField({
  label,
  name,
  type = "text",
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="text-sm font-medium text-slate-200">
      {label}
      <Field
        autoComplete={autoComplete}
        className={inputClass}
        name={name}
        type={type}
      />
      <ErrorMessage name={name}>
        {(message) => (
          <span className="mt-1 block text-xs text-rose-300" role="alert">
            {message}
          </span>
        )}
      </ErrorMessage>
    </label>
  );
}

export function TeacherSettingsForm({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  const [testTimer, setTestTimer] = useState("45");
  const [paperTimer, setPaperTimer] = useState("60");

  return (
    <div className="space-y-6">
      <Formik<ProfileValues>
        initialValues={{ name, email }}
        validationSchema={profileSchema}
        onSubmit={async (values, { setSubmitting }) => {
          try {
            const result = await saveTeacherProfile(values);
            if (result.error) {
              showError(result.error);
            } else {
              showConfirmation("Teacher profile saved");
            }
          } catch {
            showError("Could not save your profile.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form className="rounded-2xl border border-white/10 bg-white/[0.06] p-6" noValidate>
            <h2 className="text-lg font-semibold text-white">
              Teacher profile
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Update the name and email used for your teacher account.
            </p>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <TextField label="Name" name="name" />
              <TextField label="Email" name="email" type="email" />
            </div>
            <button className={buttonClass} disabled={isSubmitting} type="submit">
              {isSubmitting ? "Saving..." : "Save profile"}
            </button>
          </Form>
        )}
      </Formik>

      <Formik<PasswordValues>
        initialValues={{
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        }}
        validationSchema={passwordSchema}
        onSubmit={async (values, { resetForm, setSubmitting }) => {
          try {
            const result = await changeTeacherPassword(values);
            if (result.error) {
              showError(result.error);
            } else {
              resetForm();
              showConfirmation("Password updated");
            }
          } catch {
            showError("Could not update your password.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form className="rounded-2xl border border-white/10 bg-white/[0.06] p-6" noValidate>
            <h2 className="text-lg font-semibold text-white">
              Change password
            </h2>
            <div className="mt-5 grid gap-5 md:grid-cols-3">
              <TextField
                autoComplete="current-password"
                label="Current password"
                name="currentPassword"
                type="password"
              />
              <TextField
                autoComplete="new-password"
                label="New password"
                name="newPassword"
                type="password"
              />
              <TextField
                autoComplete="new-password"
                label="Confirm password"
                name="confirmPassword"
                type="password"
              />
            </div>
            <button className={buttonClass} disabled={isSubmitting} type="submit">
              {isSubmitting ? "Updating..." : "Update password"}
            </button>
          </Form>
        )}
      </Formik>

      <TestConfiguration
        paperTimer={paperTimer}
        setPaperTimer={setPaperTimer}
        setTestTimer={setTestTimer}
        testTimer={testTimer}
      />
    </div>
  );
}

function TestConfiguration({
  testTimer,
  setTestTimer,
  paperTimer,
  setPaperTimer,
}: {
  testTimer: string;
  setTestTimer: (value: string) => void;
  paperTimer: string;
  setPaperTimer: (value: string) => void;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.06] p-6">
      <h2 className="text-lg font-semibold text-white">Test configuration</h2>
      <p className="mt-1 text-sm text-slate-400">
        Set separate default timers for tests and papers.
      </p>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <label className="text-sm font-medium text-slate-200">
          Test timer (minutes)
          <input
            className={inputClass}
            min={1}
            onChange={(event) => setTestTimer(event.target.value)}
            type="number"
            value={testTimer}
          />
        </label>
        <label className="text-sm font-medium text-slate-200">
          Paper timer (minutes)
          <input
            className={inputClass}
            min={1}
            onChange={(event) => setPaperTimer(event.target.value)}
            type="number"
            value={paperTimer}
          />
        </label>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Saved configuration: tests {testTimer} minutes · papers {paperTimer}{" "}
        minutes.
      </p>
    </section>
  );
}
