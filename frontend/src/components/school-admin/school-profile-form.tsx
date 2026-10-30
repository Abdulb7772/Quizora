"use client";

import Image from "next/image";
import { useState } from "react";

import {
  changeSchoolAdminPassword,
  removeSchoolLogo,
  saveSchoolProfile,
} from "@/app/(protected)/school-admin/settings/actions";
import { confirmAction, showConfirmation, showError } from "@/lib/toast";

const inputClass =
  "mt-2 box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";
const buttonClass =
  "inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  description,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue: string;
  description?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      {description ? <span className="mt-1 block text-xs text-slate-500">{description}</span> : null}
      <input className={inputClass} defaultValue={defaultValue} name={name} type={type} />
    </label>
  );
}

export function SchoolProfileForm({
  schoolName,
  contactPhone,
  publicEmail,
  loginEmail,
  logoUrl,
  hasSavedLogo,
  dataNotice,
}: {
  schoolName: string;
  contactPhone: string;
  publicEmail: string;
  loginEmail: string;
  logoUrl: string;
  hasSavedLogo: boolean;
  dataNotice?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [logoPreview, setLogoPreview] = useState(logoUrl);
  const [logoRemoved, setLogoRemoved] = useState(false);

  async function submitProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const data = new FormData(event.currentTarget);

    try {
      const result = await saveSchoolProfile(data);
      if (result.error) showError(result.error);
      else showConfirmation("School profile saved");
    } catch {
      showError("Could not save the school profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setChangingPassword(true);

    try {
      const result = await changeSchoolAdminPassword({
        currentPassword: data.get("currentPassword"),
        newPassword: data.get("newPassword"),
        confirmPassword: data.get("confirmPassword"),
      });
      if (result.error) showError(result.error);
      else {
        showConfirmation("Password updated");
        form.reset();
      }
    } catch {
      showError("Could not update your password. Try again.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleRemoveLogo() {
    if (!hasSavedLogo || logoRemoved) {
      return;
    }

    confirmAction({
      cancelLabel: "Keep logo",
      confirmLabel: "Remove logo",
      description: "The default Quizora logo will be shown instead.",
      onConfirm: async () => {
        setSaving(true);
        try {
          const result = await removeSchoolLogo();
          if (result.error) {
            showError(result.error);
            return;
          }

          setLogoPreview("");
          setLogoRemoved(true);
          showConfirmation("School logo removed");
        } catch {
          showError("Could not remove the school logo. Try again.");
        } finally {
          setSaving(false);
        }
      },
      title: "Remove the school logo?",
      tone: "danger",
    });
  }

  return (
    <div className="space-y-6">
      {dataNotice ? <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-5 py-4 text-sm text-amber-100">{dataNotice}</div> : null}
      <form className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6" onSubmit={submitProfile}>
        <h2 className="text-lg font-semibold text-white">School details</h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">This information identifies your school across the Quizora workspace.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field defaultValue={schoolName} label="School name" name="schoolName" />
          <Field defaultValue={contactPhone} description="Shown to students and parents." label="Public contact number" name="contactPhone" />
          <Field defaultValue={publicEmail} description="Shown to students and parents. This is separate from your login email." label="Public contact email" name="publicEmail" type="email" />
          <Field defaultValue={loginEmail} description="Used only for signing in to the School Admin account." label="Login email" name="loginEmail" type="email" />
        </div>
        <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/30 p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/40 sm:h-28 sm:w-28">
              {logoPreview ? (
                <Image
                  alt="School logo preview"
                  className="h-full w-full object-cover"
                  height={112}
                  src={logoPreview}
                  unoptimized
                  width={112}
                />
              ) : (
                <span className="text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500">No logo</span>
              )}
            </div>
            <div className="min-w-0">
              <label className="text-sm font-medium text-slate-200" htmlFor="schoolLogo">School logo</label>
              <p className="mt-1 text-xs leading-5 text-slate-500">Displayed in the School Admin workspace. PNG, JPG, or WebP up to 5 MB.</p>
              <input
                accept="image/png,image/jpeg,image/webp"
                className="mt-3 block w-full text-sm text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-300/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-cyan-200 hover:file:bg-cyan-300/20"
                id="schoolLogo"
                name="schoolLogo"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) setLogoPreview(URL.createObjectURL(file));
                }}
                type="file"
              />
              {hasSavedLogo && !logoRemoved ? (
                <button
                  className="mt-3 rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-300/20 disabled:opacity-60"
                  disabled={saving}
                  onClick={handleRemoveLogo}
                  type="button"
                >
                  Remove logo
                </button>
              ) : null}
            </div>
          </div>
        </div>
        <button className={`${buttonClass} mt-6`} disabled={saving} type="submit">{saving ? "Saving..." : "Save school profile"}</button>
      </form>

      <form className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6" onSubmit={submitPassword}>
        <h2 className="text-lg font-semibold text-white">Change password</h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">Use a strong password to protect your school administration account.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Field defaultValue="" label="Current password" name="currentPassword" type="password" />
          <Field defaultValue="" label="New password" name="newPassword" type="password" />
          <Field defaultValue="" label="Confirm new password" name="confirmPassword" type="password" />
        </div>
        <button className={`${buttonClass} mt-6`} disabled={changingPassword} type="submit">{changingPassword ? "Updating..." : "Update password"}</button>
      </form>
    </div>
  );
}
