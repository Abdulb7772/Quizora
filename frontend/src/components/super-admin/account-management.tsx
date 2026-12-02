"use client";

import { Field, Form, Formik } from "formik";
import { useMemo, useState } from "react";
import { showConfirmation, showError } from "@/lib/toast";
import {
  emailField,
  nameField,
  optionalPasswordField,
  passwordField,
} from "@/lib/validation";
import * as Yup from "yup";

export type ManagedAccount = {
  id: string;
  name: string;
  email: string;
  role: "school_admin" | "teacher" | "student";
  schoolId: string | null;
  isActive: boolean;
  isVerified: boolean;
};

export type SchoolOption = {
  code: string;
  name: string;
};

type AccountValues = {
  name: string;
  email: string;
  password: string;
  role: ManagedAccount["role"];
  schoolId: string;
};

type EditAccountValues = Omit<AccountValues, "password"> & {
  password: string;
};

const schema = Yup.object({
  name: nameField,
  email: emailField,
  password: passwordField,
  role: Yup.mixed<AccountValues["role"]>()
    .oneOf(["school_admin", "teacher", "student"], "Choose a valid role.")
    .required("Role is required."),
  schoolId: Yup.string()
    .trim()
    .max(120, "School must be 120 characters or less.")
    .required("Select a school."),
});

const editSchema = Yup.object({
  name: nameField,
  email: emailField,
  password: optionalPasswordField,
  role: Yup.mixed<EditAccountValues["role"]>()
    .oneOf(["school_admin", "teacher", "student"], "Choose a valid role.")
    .required("Role is required."),
  schoolId: Yup.string()
    .trim()
    .max(120, "School must be 120 characters or less.")
    .required("Select a school."),
});

const inputClass = "mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 text-sm leading-5 text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";
const roleLabels = { school_admin: "School admin", teacher: "Teacher", student: "Student" };

function schoolLabel(id: string | null) {
  return id ? id.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Unassigned";
}

export function AccountManagement({
  initialAccounts,
  schools: schoolOptions,
}: {
  initialAccounts: ManagedAccount[];
  schools: SchoolOption[];
}) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<ManagedAccount | null>(null);
  const [query, setQuery] = useState("");
  const schools = useMemo(
    () =>
      [
        ...new Set([
          ...schoolOptions.map((school) => school.code),
          ...accounts
            .map((account) => account.schoolId)
            .filter((id): id is string => Boolean(id)),
        ]),
      ].sort(),
    [accounts, schoolOptions],
  );
  const schoolNames = useMemo(
    () => new Map(schoolOptions.map((school) => [school.code, school.name])),
    [schoolOptions],
  );
  const filteredAccounts = accounts.filter((account) => {
    const value = query.toLowerCase();
    return !value || `${account.name} ${account.email} ${account.schoolId ?? ""}`.toLowerCase().includes(value);
  });

  async function changeStatus(account: ManagedAccount) {
    const nextStatus = !account.isActive;
    const response = await fetch("/api/super-admin/accounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: account.id, isActive: nextStatus }),
    });
    const result = (await response.json()) as { error?: string };

    if (!response.ok) {
      showError(result.error ?? "Unable to update account");
      return;
    }

    setAccounts((current) => current.map((item) => item.id === account.id ? { ...item, isActive: nextStatus } : item));
    showConfirmation(nextStatus ? "Account unblocked" : "Account suspended");
  }

  async function deleteAccount(account: ManagedAccount) {
    if (!window.confirm(`Delete ${account.name}'s account? This cannot be undone.`)) {
      return;
    }

    const response = await fetch("/api/super-admin/accounts", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: account.id }),
    });
    const result = (await response.json()) as { error?: string };

    if (!response.ok) {
      showError(result.error ?? "Unable to delete account");
      return;
    }

    setAccounts((current) => current.filter((item) => item.id !== account.id));
    showConfirmation("Account deleted");
  }

  function openEditForm(account: ManagedAccount) {
    setEditingAccount(account);
    setShowForm(false);
  }

  return (
    <div className="min-w-0 space-y-8">
      <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <div className="mb-3 inline-flex rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">Access control</div>
          <h1 className="m-0 break-words text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">Account management</h1>
          <p className="m-0 mt-3 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">Add users to registered schools and control access across the Quizora platform.</p>
        </div>
        <button className="h-11 shrink-0 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:-translate-y-0.5 hover:brightness-110" onClick={() => setShowForm((value) => !value)} type="button">
          {showForm ? "Close form" : "Add user"}
        </button>
      </header>

      {showForm ? (
        <section className="rounded-2xl border border-cyan-300/20 bg-white/[0.07] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md sm:p-6">
          <h2 className="m-0 text-lg font-semibold leading-6 text-white">Create a school user</h2>
          <p className="m-0 mt-2 text-sm leading-6 text-slate-400">New accounts are active immediately and can sign in with the password you provide.</p>
          <Formik<AccountValues>
            initialValues={{ name: "", email: "", password: "", role: "teacher", schoolId: schools[0] ?? "" }}
            validationSchema={schema}
            onSubmit={async (values, { resetForm }) => {
              const response = await fetch("/api/super-admin/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
              const result = (await response.json()) as { account?: ManagedAccount; error?: string };
              if (!response.ok || !result.account) {
                showError(result.error ?? "Unable to create account");
                return;
              }
              setAccounts((current) => [...current, result.account!].sort((a, b) => a.name.localeCompare(b.name)));
              resetForm({ values: { ...values, name: "", email: "", password: "" } });
              setShowForm(false);
              showConfirmation("Account created");
            }}
          >
            {({ errors, touched, isSubmitting }) => (
              <Form className="mt-6 grid gap-4 md:grid-cols-2">
                {([
                  ["name", "Full name", "text", "e.g. Ayesha Khan"],
                  ["email", "Email address", "email", "name@school.com"],
                  ["password", "Temporary password", "password", "At least 8 characters"],
                ] as const).map(([name, label, type, placeholder]) => (
                  <label className="block text-sm font-medium leading-5 text-slate-300" key={name}>
                    {label}
                    <Field className={inputClass} name={name} placeholder={placeholder} type={type} />
                    {touched[name] && errors[name] ? <span className="mt-1 block text-xs leading-5 text-red-300">{errors[name]}</span> : null}
                  </label>
                ))}
                <label className="block text-sm font-medium leading-5 text-slate-300">
                  Role
                  <Field as="select" className={inputClass} name="role">
                    <option value="school_admin">School admin</option>
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                  </Field>
                </label>
                <label className="block text-sm font-medium leading-5 text-slate-300">
                  School
                  <Field as="select" className={inputClass} name="schoolId">
                    <option value="">Select a school</option>
                    {schools.map((school) => (
                      <option key={school} value={school}>
                        {schoolNames.get(school) ?? schoolLabel(school)}
                      </option>
                    ))}
                  </Field>
                  {touched.schoolId && errors.schoolId ? <span className="mt-1 block text-xs leading-5 text-red-300">{errors.schoolId}</span> : null}
                </label>
                <div className="flex justify-end md:col-span-2">
                  <button className="h-11 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white disabled:opacity-50" disabled={isSubmitting} type="submit">{isSubmitting ? "Creating..." : "Create account"}</button>
                </div>
              </Form>
            )}
          </Formik>
        </section>
      ) : null}

      {editingAccount ? (
        <section className="rounded-2xl border border-violet-300/20 bg-white/[0.07] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="m-0 text-lg font-semibold leading-6 text-white">Edit user</h2>
              <p className="m-0 mt-2 text-sm leading-6 text-slate-400">Update account details or set a new password. Leave the password blank to keep it unchanged.</p>
            </div>
            <button className="text-sm font-semibold text-slate-400 hover:text-white" onClick={() => setEditingAccount(null)} type="button">Cancel</button>
          </div>
          <Formik<EditAccountValues>
            initialValues={{
              name: editingAccount.name,
              email: editingAccount.email,
              password: "",
              role: editingAccount.role,
              schoolId: editingAccount.schoolId ?? "",
            }}
            validationSchema={editSchema}
            onSubmit={async (values, { setSubmitting }) => {
              const response = await fetch("/api/super-admin/accounts", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: editingAccount.id, ...values }),
              });
              const result = (await response.json()) as { account?: ManagedAccount; error?: string };
              setSubmitting(false);
              if (!response.ok || !result.account) {
                showError(result.error ?? "Unable to update account");
                return;
              }
              setAccounts((current) => current.map((account) => account.id === result.account!.id ? result.account! : account).sort((a, b) => a.name.localeCompare(b.name)));
              setEditingAccount(null);
              showConfirmation("Account updated");
            }}
          >
            {({ errors, touched, isSubmitting }) => (
              <Form className="mt-6 grid gap-4 md:grid-cols-2">
                {([
                  ["name", "Full name", "text", "e.g. Ayesha Khan"],
                  ["email", "Email address", "email", "name@school.com"],
                  ["password", "New password (optional)", "password", "Leave blank to keep current password"],
                ] as const).map(([name, label, type, placeholder]) => (
                  <label className="block text-sm font-medium leading-5 text-slate-300" key={name}>
                    {label}
                    <Field className={inputClass} name={name} placeholder={placeholder} type={type} />
                    {touched[name] && errors[name] ? <span className="mt-1 block text-xs leading-5 text-red-300">{errors[name]}</span> : null}
                  </label>
                ))}
                <label className="block text-sm font-medium leading-5 text-slate-300">
                  Role
                  <Field as="select" className={inputClass} name="role">
                    <option value="school_admin">School admin</option>
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                  </Field>
                </label>
                <label className="block text-sm font-medium leading-5 text-slate-300">
                  School
                  <Field as="select" className={inputClass} name="schoolId">
                    <option value="">Select a school</option>
                    {schools.map((school) => (
                      <option key={school} value={school}>
                        {schoolNames.get(school) ?? schoolLabel(school)}
                      </option>
                    ))}
                  </Field>
                  {touched.schoolId && errors.schoolId ? <span className="mt-1 block text-xs leading-5 text-red-300">{errors.schoolId}</span> : null}
                </label>
                <div className="flex justify-end gap-3 md:col-span-2">
                  <button className="h-11 rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-200 hover:bg-white/10" onClick={() => setEditingAccount(null)} type="button">Cancel</button>
                  <button className="h-11 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-400 px-5 text-sm font-semibold text-white disabled:opacity-50" disabled={isSubmitting} type="submit">{isSubmitting ? "Saving..." : "Save changes"}</button>
                </div>
              </Form>
            )}
          </Formik>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] shadow-xl shadow-slate-950/10 backdrop-blur-md">
        <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <h2 className="m-0 text-lg font-semibold leading-6 text-white">Platform accounts</h2>
            <p className="m-0 mt-2 text-sm leading-6 text-slate-400">{accounts.length} managed user{accounts.length === 1 ? "" : "s"}</p>
          </div>
          <input className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60 sm:w-72" onChange={(event) => setQuery(event.target.value)} placeholder="Search accounts..." value={query} />
        </div>
        {filteredAccounts.length === 0 ? <p className="p-12 text-center text-sm leading-6 text-slate-400">No accounts match your search.</p> : (
          <div className="divide-y divide-white/10">
            {filteredAccounts.map((account) => (
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={account.id}>
                <div className="min-w-0">
                  <p className="m-0 truncate text-sm font-semibold leading-5 text-white">{account.name}</p>
                  <p className="m-0 mt-1 truncate text-sm leading-5 text-slate-400">{account.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs leading-4">
                    <span className="rounded-full bg-cyan-300/10 px-2 py-0.5 text-cyan-200">{schoolLabel(account.schoolId)}</span>
                    <span className="rounded-full bg-violet-300/10 px-2 py-0.5 text-violet-200">{roleLabels[account.role]}</span>
                    <span className={account.isActive ? "text-emerald-300" : "text-amber-300"}>{account.isActive ? "Active" : "Suspended"}</span>
                    <span className={account.isVerified ? "rounded-full bg-emerald-300/10 px-2 py-0.5 text-emerald-200" : "rounded-full bg-slate-300/10 px-2 py-0.5 text-slate-300"}>{account.isVerified ? "Verified" : "Unverified"}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button className="h-9 rounded-lg border border-violet-300/30 bg-violet-300/10 px-3 text-xs font-semibold text-violet-100 transition hover:bg-violet-300/20" onClick={() => openEditForm(account)} type="button">Edit</button>
                  <button className="h-9 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10" onClick={() => void changeStatus(account)} type="button">{account.isActive ? "Suspend" : "Unblock"}</button>
                  <button className="h-9 rounded-lg border border-red-300/30 bg-red-300/10 px-3 text-xs font-semibold text-red-200 transition hover:bg-red-300/20" onClick={() => void deleteAccount(account)} type="button">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
