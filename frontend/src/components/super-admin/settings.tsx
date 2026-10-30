"use client";

import { useState } from "react";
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

const inputClass =
  "mt-2 box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";

const primaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60";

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
  defaultChecked,
}: {
  name: string;
  title: string;
  description: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-slate-950/30 p-4 transition hover:border-white/20">
      <input
        className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-400"
        defaultChecked={defaultChecked}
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
  const [pending, setPending] = useState(false);
  const [passwordPending, setPasswordPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    const values: PlatformSettingsValues = {
      platformName: String(data.get("platformName") ?? ""),
      supportEmail: String(data.get("supportEmail") ?? ""),
      timezone: String(data.get("timezone") ?? "UTC"),
      academicYear: String(data.get("academicYear") ?? ""),
      termStructure: String(
        data.get("termStructure") ?? "semester",
      ) as PlatformSettingsValues["termStructure"],
      curriculum: String(data.get("curriculum") ?? ""),
      passingPercentage: Number(data.get("passingPercentage")),
      allowSelfRegistration: data.get("allowSelfRegistration") === "on",
      requireEmailVerification: data.get("requireEmailVerification") === "on",
      sessionTimeoutMinutes: Number(data.get("sessionTimeoutMinutes")),
      passwordMinLength: Number(data.get("passwordMinLength")),
      maintenanceMode: data.get("maintenanceMode") === "on",
      maintenanceMessage: String(data.get("maintenanceMessage") ?? ""),
      defaultTrialDays: Number(data.get("defaultTrialDays")),
      currency: String(
        data.get("currency") ?? "USD",
      ) as PlatformSettingsValues["currency"],
      notifyNewSchool: data.get("notifyNewSchool") === "on",
      notifySubscription: data.get("notifySubscription") === "on",
      weeklyDigest: data.get("weeklyDigest") === "on",
    };

    setPending(true);

    try {
      const result = await savePlatformSettings(values);

      if (result.error) {
        showError(result.error);
        return;
      }

      showConfirmation("Settings saved");
    } catch {
      showError("Could not save settings. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function handlePasswordChange(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setPasswordPending(true);

    try {
      const result = await changeSuperAdminPassword({
        currentPassword: String(data.get("currentPassword") ?? ""),
        newPassword: String(data.get("newPassword") ?? ""),
        confirmPassword: String(data.get("confirmPassword") ?? ""),
      });

      if (result.error) {
        showError(result.error);
        return;
      }

      showConfirmation("Password updated");
      form.reset();
    } catch {
      showError("Could not update your password. Try again.");
    } finally {
      setPasswordPending(false);
    }
  }

  return (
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
            disabled={pending}
            form="platform-settings-form"
            type="reset"
          >
            Discard
          </button>
          <button
            className={primaryButton}
            disabled={pending}
            form="platform-settings-form"
            type="submit"
          >
            {pending ? "Saving..." : "Save changes"}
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

      <form
        className="space-y-5"
        id="platform-settings-form"
        onSubmit={handleSubmit}
      >
        <Section
          title="General"
          description="Basic platform identity and the default timezone used across the app."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label className="block text-sm font-medium text-slate-300">
              Platform name
              <input
                className={inputClass}
                defaultValue={initialSettings.platformName}
                maxLength={80}
                minLength={2}
                name="platformName"
                required
                type="text"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Support email
              <input
                className={inputClass}
                defaultValue={initialSettings.supportEmail}
                maxLength={120}
                name="supportEmail"
                placeholder="support@example.com"
                type="email"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Default timezone
              <select
                className={inputClass}
                defaultValue={initialSettings.timezone}
                name="timezone"
              >
                {timezoneOptions.map((timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Section>

        <Section
          title="Academic"
          description="Defaults used when a school does not override the academic structure."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="block text-sm font-medium text-slate-300">
              Academic year
              <input
                className={inputClass}
                defaultValue={initialSettings.academicYear}
                name="academicYear"
                pattern="\d{4}-\d{4}"
                placeholder="2026-2027"
                required
                title="Use the format YYYY-YYYY."
                type="text"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Term structure
              <select
                className={inputClass}
                defaultValue={initialSettings.termStructure}
                name="termStructure"
              >
                {termStructureOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Curriculum / board
              <input
                className={inputClass}
                defaultValue={initialSettings.curriculum}
                maxLength={120}
                name="curriculum"
                placeholder="e.g. Federal Board"
                type="text"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Passing percentage
              <input
                className={inputClass}
                defaultValue={initialSettings.passingPercentage}
                max={100}
                min={0}
                name="passingPercentage"
                required
                type="number"
              />
            </label>
          </div>
        </Section>

        <Section
          title="Access & security"
          description="Control who can join and how long sessions stay active."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Toggle
              defaultChecked={initialSettings.allowSelfRegistration}
              description="Let school admins create accounts without super admin approval."
              name="allowSelfRegistration"
              title="Allow self-registration"
            />
            <Toggle
              defaultChecked={initialSettings.requireEmailVerification}
              description="Require users to verify their email before signing in."
              name="requireEmailVerification"
              title="Require email verification"
            />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-medium text-slate-300">
              Session timeout (minutes)
              <input
                className={inputClass}
                defaultValue={initialSettings.sessionTimeoutMinutes}
                max={1440}
                min={5}
                name="sessionTimeoutMinutes"
                required
                type="number"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Minimum password length
              <input
                className={inputClass}
                defaultValue={initialSettings.passwordMinLength}
                max={64}
                min={6}
                name="passwordMinLength"
                required
                type="number"
              />
            </label>
          </div>
        </Section>

        <Section
          title="Subscription defaults"
          description="Applied to new schools until a custom plan is assigned."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-medium text-slate-300">
              Default trial length (days)
              <input
                className={inputClass}
                defaultValue={initialSettings.defaultTrialDays}
                max={365}
                min={0}
                name="defaultTrialDays"
                required
                type="number"
              />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              Currency
              <select
                className={inputClass}
                defaultValue={initialSettings.currency}
                name="currency"
              >
                {currencyOptions.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Section>

        <Section
          title="Notifications"
          description="Choose which platform events should notify the super admin team."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Toggle
              defaultChecked={initialSettings.notifyNewSchool}
              description="Receive an email when a new school is added."
              name="notifyNewSchool"
              title="New school alerts"
            />
            <Toggle
              defaultChecked={initialSettings.notifySubscription}
              description="Receive an email when a subscription starts or changes."
              name="notifySubscription"
              title="Subscription alerts"
            />
            <Toggle
              defaultChecked={initialSettings.weeklyDigest}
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
            defaultChecked={initialSettings.maintenanceMode}
            description="Show the maintenance message instead of the app."
            name="maintenanceMode"
            title="Maintenance mode"
          />
          <label className="mt-4 block text-sm font-medium text-slate-300">
            Maintenance message
            <textarea
              className={`${inputClass} h-28 py-3`}
              defaultValue={initialSettings.maintenanceMessage}
              maxLength={300}
              name="maintenanceMessage"
              placeholder="We will be back shortly."
            />
          </label>
        </Section>

        <div className="flex justify-end">
          <button
            className={primaryButton}
            disabled={pending}
            type="submit"
          >
            {pending ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>

      <Section
        title="Change password"
        description="Update the password for your super admin account."
      >
        <form
          className="grid gap-4 md:grid-cols-3"
          onSubmit={handlePasswordChange}
        >
          <label className="block text-sm font-medium text-slate-300">
            Current password
            <input
              autoComplete="current-password"
              className={inputClass}
              name="currentPassword"
              required
              type="password"
            />
          </label>
          <label className="block text-sm font-medium text-slate-300">
            New password
            <input
              autoComplete="new-password"
              className={inputClass}
              maxLength={128}
              minLength={8}
              name="newPassword"
              required
              type="password"
            />
          </label>
          <label className="block text-sm font-medium text-slate-300">
            Confirm new password
            <input
              autoComplete="new-password"
              className={inputClass}
              maxLength={128}
              minLength={8}
              name="confirmPassword"
              required
              type="password"
            />
          </label>
          <div className="flex justify-end md:col-span-3">
            <button
              className={primaryButton}
              disabled={passwordPending}
              type="submit"
            >
              {passwordPending ? "Updating..." : "Update password"}
            </button>
          </div>
        </form>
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
  );
}
