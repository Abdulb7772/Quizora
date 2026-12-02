"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { showConfirmation, showError } from "@/lib/toast";

import {
  changeSuperAdminPassword,
  savePlatformSettings,
} from "@/app/(protected)/super-admin/settings/actions";
import {
  currencyOptions,
  termStructureOptions,
  timezoneOptions,
  type PlatformSettingsValues,
} from "@/lib/platform-settings";
import {
  optionalEmailField,
  passwordField,
  textField,
} from "@/lib/validation";
import * as Yup from "yup";

const inputClass =
  "mt-2 box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";

const primaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60";

function integerField(label: string, min: number, max: number) {
  return Yup.number()
    .typeError(`${label} must be a number.`)
    .integer(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} cannot exceed ${max}.`)
    .required(`${label} is required.`);
}

const settingsSchema = Yup.object({
  platformName: textField("Platform name", 80, 2),
  supportEmail: optionalEmailField,
  timezone: Yup.string()
    .oneOf([...timezoneOptions], "Choose a valid timezone.")
    .required("Choose a timezone."),
  academicYear: Yup.string()
    .trim()
    .matches(/^\d{4}-\d{4}$/, "Use the format YYYY-YYYY.")
    .required("Academic year is required."),
  termStructure: Yup.string()
    .oneOf(
      termStructureOptions.map((option) => option.value),
      "Choose a valid term structure.",
    )
    .required("Term structure is required."),
  curriculum: Yup.string()
    .trim()
    .max(120, "Curriculum must be 120 characters or less."),
  passingPercentage: integerField("Passing percentage", 0, 100),
  allowSelfRegistration: Yup.boolean(),
  requireEmailVerification: Yup.boolean(),
  sessionTimeoutMinutes: integerField("Session timeout", 5, 1440),
  passwordMinLength: integerField("Minimum password length", 6, 64),
  maintenanceMode: Yup.boolean(),
  maintenanceMessage: Yup.string()
    .trim()
    .max(300, "Maintenance message must be 300 characters or less.")
    .when("maintenanceMode", {
      is: true,
      then: (schema) =>
        schema
          .min(1, "Add a maintenance message when maintenance mode is on.")
          .required("Maintenance message is required."),
    }),
  defaultTrialDays: integerField("Default trial length", 0, 365),
  currency: Yup.string()
    .oneOf([...currencyOptions], "Choose a valid currency.")
    .required("Currency is required."),
  notifyNewSchool: Yup.boolean(),
  notifySubscription: Yup.boolean(),
  weeklyDigest: Yup.boolean(),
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

type NumericSetting =
  | "passingPercentage"
  | "sessionTimeoutMinutes"
  | "passwordMinLength"
  | "defaultTrialDays";

type SettingsFormValues = Omit<PlatformSettingsValues, NumericSetting> &
  Record<NumericSetting, string>;

type PasswordValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-400">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Toggle({
  name,
  title,
  description,
}: {
  name: string;
  title: string;
  description: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-slate-950/30 p-4 transition hover:border-white/20">
      <Field
        className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400"
        name={name}
        type="checkbox"
      />
      <span>
        <span className="block text-sm font-medium text-slate-200">
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-slate-500">
          {description}
        </span>
      </span>
    </label>
  );
}

function FormField({
  label,
  name,
  type = "text",
  placeholder,
  min,
  max,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  autoComplete?: string;
}) {
  return (
    <label className="block text-sm font-medium text-slate-300">
      {label}
      <Field
        autoComplete={autoComplete}
        className={inputClass}
        max={max}
        min={min}
        name={name}
        placeholder={placeholder}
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

export function SettingsForm({
  initialSettings,
  lastSavedLabel,
  system,
  dataNotice,
}: {
  initialSettings: PlatformSettingsValues;
  lastSavedLabel: string | null;
  system: { appUrl: string; environment: string; database: string };
  dataNotice?: string;
}) {
  const initialValues: SettingsFormValues = {
    ...initialSettings,
    passingPercentage: String(initialSettings.passingPercentage),
    sessionTimeoutMinutes: String(initialSettings.sessionTimeoutMinutes),
    passwordMinLength: String(initialSettings.passwordMinLength),
    defaultTrialDays: String(initialSettings.defaultTrialDays),
  };

  return (
    <Formik<SettingsFormValues>
      initialValues={initialValues}
      validationSchema={settingsSchema}
      onSubmit={async (values, { setSubmitting }) => {
        const payload: PlatformSettingsValues = {
          ...values,
          passingPercentage: Number(values.passingPercentage),
          sessionTimeoutMinutes: Number(values.sessionTimeoutMinutes),
          passwordMinLength: Number(values.passwordMinLength),
          defaultTrialDays: Number(values.defaultTrialDays),
        };

        try {
          const result = await savePlatformSettings(payload);

          if (result.error) {
            showError(result.error);
            return;
          }

          showConfirmation("Settings saved");
        } catch {
          showError("Could not save settings. Try again.");
        } finally {
          setSubmitting(false);
        }
      }}
    >
      {({ isSubmitting, resetForm }) => (
        <div className="space-y-8">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
                Configuration
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Platform settings
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                Control platform defaults, access rules, billing, and
                notifications.
                {lastSavedLabel ? ` Last saved ${lastSavedLabel}.` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className={secondaryButton}
                disabled={isSubmitting}
                onClick={() => resetForm()}
                type="button"
              >
                Discard
              </button>
              <button
                className={primaryButton}
                disabled={isSubmitting}
                form="platform-settings-form"
                type="submit"
              >
                {isSubmitting ? "Saving..." : "Save changes"}
              </button>
            </div>
          </header>

          {dataNotice ? (
            <div
              className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-5 py-4 text-sm text-amber-100"
              role="alert"
            >
              <p className="font-semibold">Settings data is unavailable</p>
              <p className="mt-1">{dataNotice}</p>
            </div>
          ) : null}

          <Form className="space-y-5" id="platform-settings-form">
            <Section
              title="General"
              description="Basic platform identity and the default timezone used across the app."
            >
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <FormField
                  label="Platform name"
                  name="platformName"
                  placeholder="Quizora"
                />
                <FormField
                  label="Support email"
                  name="supportEmail"
                  placeholder="support@example.com"
                  type="email"
                />
                <label className="block text-sm font-medium text-slate-300">
                  Default timezone
                  <Field as="select" className={inputClass} name="timezone">
                    {timezoneOptions.map((timezone) => (
                      <option key={timezone} value={timezone}>
                        {timezone}
                      </option>
                    ))}
                  </Field>
                  <ErrorMessage name="timezone">
                    {(message) => (
                      <span
                        className="mt-1 block text-xs text-rose-300"
                        role="alert"
                      >
                        {message}
                      </span>
                    )}
                  </ErrorMessage>
                </label>
              </div>
            </Section>

            <Section
              title="Academic"
              description="Defaults used when a school does not override the academic structure."
            >
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <FormField
                  label="Academic year"
                  name="academicYear"
                  placeholder="2026-2027"
                />
                <label className="block text-sm font-medium text-slate-300">
                  Term structure
                  <Field
                    as="select"
                    className={inputClass}
                    name="termStructure"
                  >
                    {termStructureOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Field>
                  <ErrorMessage name="termStructure">
                    {(message) => (
                      <span
                        className="mt-1 block text-xs text-rose-300"
                        role="alert"
                      >
                        {message}
                      </span>
                    )}
                  </ErrorMessage>
                </label>
                <FormField
                  label="Curriculum / board"
                  name="curriculum"
                  placeholder="e.g. Federal Board"
                />
                <FormField
                  label="Passing percentage"
                  max={100}
                  min={0}
                  name="passingPercentage"
                  type="number"
                />
              </div>
            </Section>

            <Section
              title="Access & security"
              description="Control who can join and how long sessions stay active."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Toggle
                  description="Let school admins create accounts without super admin approval."
                  name="allowSelfRegistration"
                  title="Allow self-registration"
                />
                <Toggle
                  description="Require users to verify their email before signing in."
                  name="requireEmailVerification"
                  title="Require email verification"
                />
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <FormField
                  label="Session timeout (minutes)"
                  max={1440}
                  min={5}
                  name="sessionTimeoutMinutes"
                  type="number"
                />
                <FormField
                  label="Minimum password length"
                  max={64}
                  min={6}
                  name="passwordMinLength"
                  type="number"
                />
              </div>
            </Section>

            <Section
              title="Subscription defaults"
              description="Applied to new schools until a custom plan is assigned."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="Default trial length (days)"
                  max={365}
                  min={0}
                  name="defaultTrialDays"
                  type="number"
                />
                <label className="block text-sm font-medium text-slate-300">
                  Currency
                  <Field as="select" className={inputClass} name="currency">
                    {currencyOptions.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </Field>
                  <ErrorMessage name="currency">
                    {(message) => (
                      <span
                        className="mt-1 block text-xs text-rose-300"
                        role="alert"
                      >
                        {message}
                      </span>
                    )}
                  </ErrorMessage>
                </label>
              </div>
            </Section>

            <Section
              title="Notifications"
              description="Choose which platform events should notify the super admin team."
            >
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Toggle
                  description="Receive an email when a new school is added."
                  name="notifyNewSchool"
                  title="New school alerts"
                />
                <Toggle
                  description="Receive an email when a subscription starts or changes."
                  name="notifySubscription"
                  title="Subscription alerts"
                />
                <Toggle
                  description="Send a weekly summary of platform activity."
                  name="weeklyDigest"
                  title="Weekly digest"
                />
              </div>
            </Section>

            <Section
              title="Maintenance"
              description="Temporarily pause access for non-super-admin users during upgrades."
            >
              <Toggle
                description="Show the maintenance message instead of the app."
                name="maintenanceMode"
                title="Maintenance mode"
              />
              <label className="mt-4 block text-sm font-medium text-slate-300">
                Maintenance message
                <Field
                  as="textarea"
                  className={`${inputClass} h-28 py-3`}
                  name="maintenanceMessage"
                  placeholder="We will be back shortly."
                />
                <ErrorMessage name="maintenanceMessage">
                  {(message) => (
                    <span className="mt-1 block text-xs text-rose-300" role="alert">
                      {message}
                    </span>
                  )}
                </ErrorMessage>
              </label>
            </Section>

            <div className="flex justify-end">
              <button
                className={primaryButton}
                disabled={isSubmitting}
                type="submit"
              >
                {isSubmitting ? "Saving..." : "Save changes"}
              </button>
            </div>
          </Form>

          <Section
            title="Change password"
            description="Update the password for your super admin account."
          >
            <Formik<PasswordValues>
              initialValues={{
                currentPassword: "",
                newPassword: "",
                confirmPassword: "",
              }}
              validationSchema={passwordSchema}
              onSubmit={async (values, { resetForm, setSubmitting }) => {
                try {
                  const result = await changeSuperAdminPassword(values);

                  if (result.error) {
                    showError(result.error);
                    return;
                  }

                  showConfirmation("Password updated");
                  resetForm();
                } catch {
                  showError("Could not update your password. Try again.");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {({ isSubmitting: isChangingPassword }) => (
                <Form className="grid gap-4 md:grid-cols-3">
                  <FormField
                    autoComplete="current-password"
                    label="Current password"
                    name="currentPassword"
                    type="password"
                  />
                  <FormField
                    autoComplete="new-password"
                    label="New password"
                    name="newPassword"
                    type="password"
                  />
                  <FormField
                    autoComplete="new-password"
                    label="Confirm new password"
                    name="confirmPassword"
                    type="password"
                  />
                  <div className="flex justify-end md:col-span-3">
                    <button
                      className={primaryButton}
                      disabled={isChangingPassword}
                      type="submit"
                    >
                      {isChangingPassword ? "Updating..." : "Update password"}
                    </button>
                  </div>
                </Form>
              )}
            </Formik>
          </Section>

          <Section
            title="System information"
            description="Read-only values from the running environment."
          >
            <dl className="grid gap-3 md:grid-cols-3">
              {[
                { label: "Environment", value: system.environment },
                { label: "App URL", value: system.appUrl },
                { label: "Database", value: system.database },
              ].map((row) => (
                <div
                  className="rounded-xl border border-white/10 bg-slate-950/30 px-4 py-3"
                  key={row.label}
                >
                  <dt className="text-xs text-slate-400">{row.label}</dt>
                  <dd className="mt-1 truncate text-sm font-medium text-slate-200">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>
      )}
    </Formik>
  );
}
