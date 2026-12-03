"use client";

import Image from "next/image";
import { ErrorMessage, Field, Form, Formik } from "formik";
import { useState } from "react";
import * as Yup from "yup";

import {
  changeSchoolAdminPassword,
  removeSchoolLogo,
  saveSchoolProfile,
} from "@/app/(protected)/school-admin/settings/actions";
import { confirmAction, showConfirmation, showError } from "@/lib/toast";
import {
  optionalEmailField,
  passwordField,
  textField,
} from "@/lib/validation";

const inputClass =
  "mt-2 box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";
const buttonClass =
  "inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const profileSchema = Yup.object({
  adminName: textField("Your name", 120, 2),
  schoolName: textField("School name", 120, 2),
  contactPhone: Yup.string()
    .trim()
    .max(40, "Contact number must be 40 characters or less.")
    .test(
      "phone",
      "Use digits, spaces, and + ( ) - . only.",
      (value) => !value || /^[+()\d\s.-]{7,40}$/.test(value),
    ),
  publicEmail: optionalEmailField,
  loginEmail: optionalEmailField.required("Login email is required."),
  schoolLogo: Yup.mixed<File>()
    .nullable()
    .test(
      "file-size",
      "Logo must be 5 MB or smaller.",
      (file) => !file || file.size <= 5 * 1024 * 1024,
    )
    .test(
      "file-type",
      "Logo must be a PNG, JPG, or WebP image.",
      (file) =>
        !file || ["image/jpeg", "image/png", "image/webp"].includes(file.type),
    ),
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

type ProfileValues = {
  adminName: string;
  schoolName: string;
  contactPhone: string;
  publicEmail: string;
  loginEmail: string;
  schoolLogo: File | null;
};

type PasswordValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

function TextField({
  label,
  name,
  type = "text",
  description,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  description?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      {description ? (
        <span className="mt-1 block text-xs text-slate-500">{description}</span>
      ) : null}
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

export function SchoolProfileForm({
  adminName,
  schoolName,
  contactPhone,
  publicEmail,
  loginEmail,
  logoUrl,
  hasSavedLogo,
  dataNotice,
}: {
  adminName: string;
  schoolName: string;
  contactPhone: string;
  publicEmail: string;
  loginEmail: string;
  logoUrl: string;
  hasSavedLogo: boolean;
  dataNotice?: string;
}) {
  const [logoPreview, setLogoPreview] = useState(logoUrl);
  const [logoRemoved, setLogoRemoved] = useState(false);

  async function handleRemoveLogo(
    setFieldValue: (field: string, value: File | null) => void,
  ) {
    if (!hasSavedLogo || logoRemoved) {
      return;
    }

    confirmAction({
      cancelLabel: "Keep logo",
      confirmLabel: "Remove logo",
      description: "The default Quizora logo will be shown instead.",
      onConfirm: async () => {
        try {
          const result = await removeSchoolLogo();
          if (result.error) {
            showError(result.error);
            return;
          }

          setFieldValue("schoolLogo", null);
          setLogoPreview("");
          setLogoRemoved(true);
          showConfirmation("School logo removed");
        } catch {
          showError("Could not remove the school logo. Try again.");
        }
      },
      title: "Remove the school logo?",
      tone: "danger",
    });
  }

  return (
    <div className="space-y-6">
      {dataNotice ? (
        <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-5 py-4 text-sm text-amber-100">
          {dataNotice}
        </div>
      ) : null}
      <Formik<ProfileValues>
        initialValues={{
          adminName,
          schoolName,
          contactPhone,
          publicEmail,
          loginEmail,
          schoolLogo: null,
        }}
        validationSchema={profileSchema}
        onSubmit={async (values, { setSubmitting, setFieldValue }) => {
          const data = new FormData();
          data.set("adminName", values.adminName.trim());
          data.set("schoolName", values.schoolName.trim());
          data.set("contactPhone", values.contactPhone.trim());
          data.set("publicEmail", values.publicEmail.trim());
          data.set("loginEmail", values.loginEmail.trim());
          if (values.schoolLogo) {
            data.set("schoolLogo", values.schoolLogo);
          }

          try {
            const result = await saveSchoolProfile(data);
            if (result.error) {
              showError(result.error);
            } else {
              showConfirmation("School profile saved");
              setFieldValue("schoolLogo", null);
            }
          } catch {
            showError("Could not save the school profile. Try again.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting, setFieldValue }) => (
          <Form className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6" noValidate>
            <h2 className="text-lg font-semibold text-white">School details</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Manage the School Admin account and the information shown for your school.
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <TextField
                autoComplete="name"
                description="Shown as the account name in the School Admin workspace."
                label="Your name"
                name="adminName"
              />
              <TextField label="School name" name="schoolName" />
              <TextField
                description="Shown to students and parents."
                label="Public contact number"
                name="contactPhone"
              />
              <TextField
                description="Shown to students and parents. This is separate from your login email."
                label="Public contact email"
                name="publicEmail"
                type="email"
              />
              <TextField
                description="Used only for signing in to the School Admin account."
                label="Login email"
                name="loginEmail"
                type="email"
              />
            </div>
            <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/30 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/40 sm:h-28 sm:w-28">
                  {logoPreview ? (
                    <Image
                      alt="School logo preview"
                      className="h-full w-full object-contain"
                      height={112}
                      src={logoPreview}
                      unoptimized
                      width={112}
                    />
                  ) : (
                    <span className="text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      No logo
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <label
                    className="text-sm font-medium text-slate-200"
                    htmlFor="schoolLogo"
                  >
                    School logo
                  </label>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Displayed in the School Admin workspace. PNG, JPG, or WebP up
                    to 5 MB.
                  </p>
                  <input
                    accept="image/png,image/jpeg,image/webp"
                    className="mt-3 block w-full text-sm text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-300/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-cyan-200 hover:file:bg-cyan-300/20"
                    id="schoolLogo"
                    name="schoolLogo"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setFieldValue("schoolLogo", file);
                      if (file) {
                        setLogoPreview(URL.createObjectURL(file));
                      }
                    }}
                    type="file"
                  />
                  <ErrorMessage name="schoolLogo">
                    {(message) => (
                      <span
                        className="mt-1 block text-xs text-rose-300"
                        role="alert"
                      >
                        {message}
                      </span>
                    )}
                  </ErrorMessage>
                  {hasSavedLogo && !logoRemoved ? (
                    <button
                      className="mt-3 rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-300/20 disabled:opacity-60"
                      disabled={isSubmitting}
                      onClick={() => void handleRemoveLogo(setFieldValue)}
                      type="button"
                    >
                      Remove logo
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
            <button
              className={`${buttonClass} mt-6`}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Saving..." : "Save school profile"}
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
            const result = await changeSchoolAdminPassword(values);
            if (result.error) {
              showError(result.error);
            } else {
              showConfirmation("Password updated");
              resetForm();
            }
          } catch {
            showError("Could not update your password. Try again.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {({ isSubmitting }) => (
          <Form className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6" noValidate>
            <h2 className="text-lg font-semibold text-white">Change password</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Use a strong password to protect your school administration
              account.
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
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
                label="Confirm new password"
                name="confirmPassword"
                type="password"
              />
            </div>
            <button
              className={`${buttonClass} mt-6`}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Updating..." : "Update password"}
            </button>
          </Form>
        )}
      </Formik>
    </div>
  );
}
