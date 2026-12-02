"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { useState } from "react";
import { confirmAction, showConfirmation, showError } from "@/lib/toast";
import { statusField, textField } from "@/lib/validation";
import * as Yup from "yup";

import {
  createSchool,
  deleteSchool,
  updateSchool,
} from "@/app/(protected)/super-admin/schools/actions";

export type SchoolRow = {
  id: string;
  name: string;
  code: string;
  status: "active" | "inactive";
  accountCount: number;
  createdAtLabel: string;
};

function generateCodeSuffix() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 6);
}

function schoolCodeFromName(name: string, suffix: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);

  return `${slug || "school"}-${suffix}`;
}

const schoolSchema = Yup.object({
  name: textField("School name", 100, 2),
  status: statusField,
});

const inputClass =
  "mt-2 box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";

const primaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButton =
  "inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60";

function FieldError({ name }: { name: string }) {
  return (
    <ErrorMessage name={name}>
      {(message) => (
        <span className="mt-1 block text-xs text-rose-300" role="alert">
          {message}
        </span>
      )}
    </ErrorMessage>
  );
}

type SchoolFormValues = {
  name: string;
  status: "active" | "inactive";
};

export function SchoolManager({
  schools,
  dataNotice,
}: {
  schools: SchoolRow[];
  dataNotice?: string;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [codeSuffix, setCodeSuffix] = useState(generateCodeSuffix);

  const activeSchools = schools.filter(
    (school) => school.status === "active",
  ).length;
  const linkedAccounts = schools.reduce(
    (total, school) => total + school.accountCount,
    0,
  );

  function handleDelete(school: SchoolRow) {
    confirmAction({
      title: `Delete "${school.name}"?`,
      description: "This cannot be undone.",
      confirmLabel: "Delete school",
      tone: "danger",
      onConfirm: () => {
        void performDelete(school);
      },
    });
  }

  async function performDelete(school: SchoolRow) {
    setPending(true);

    try {
      const result = await deleteSchool({ id: school.id });

      if (result.error) {
        showError(result.error);
        return;
      }

      showConfirmation("School deleted");
    } catch {
      showError("Could not delete the school. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            Management
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            School management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Add schools and manage their status. A school code links platform
            accounts to that school.
          </p>
        </div>
        <button
          className={primaryButton}
          onClick={() => {
            setShowAdd((value) => {
              const nextValue = !value;
              if (nextValue) {
                setCodeSuffix(generateCodeSuffix());
              }
              return nextValue;
            });
          }}
          type="button"
        >
          {showAdd ? "Close form" : "Add school"}
        </button>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total schools", value: schools.length },
          { label: "Active schools", value: activeSchools },
          { label: "Linked accounts", value: linkedAccounts },
        ].map((stat) => (
          <article
            className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md"
            key={stat.label}
          >
            <p className="text-sm text-slate-400">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white">
              {stat.value}
            </p>
          </article>
        ))}
      </section>

      {dataNotice ? (
        <div
          className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-5 py-4 text-sm text-amber-100"
          role="alert"
        >
          <p className="font-semibold">School data is unavailable</p>
          <p className="mt-1">{dataNotice}</p>
        </div>
      ) : null}

      {showAdd ? (
        <section className="rounded-2xl border border-cyan-300/20 bg-white/[0.06] p-5 backdrop-blur-md sm:p-6">
          <h2 className="text-lg font-semibold text-white">Add a school</h2>
          <p className="mt-1 text-sm text-slate-400">
            This unique code is generated automatically and will be used to link
            accounts to the school.
          </p>
          <Formik<SchoolFormValues>
            initialValues={{ name: "", status: "active" }}
            validationSchema={schoolSchema}
            onSubmit={async (values, { setSubmitting }) => {
              const code = schoolCodeFromName(values.name, codeSuffix);

              try {
                const result = await createSchool({ ...values, code });

                if (result.error) {
                  showError(result.error);
                  return;
                }

                showConfirmation(
                  result.code
                    ? `School added. Code: ${result.code}`
                    : "School added",
                );
                setCodeSuffix(generateCodeSuffix());
                setShowAdd(false);
              } catch {
                showError("Could not add the school. Try again.");
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {({ isSubmitting, values }) => (
              <Form className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_180px_auto] xl:items-end" noValidate>
                <label className="block text-sm font-medium text-slate-300">
                  School name
                  <Field
                    className={inputClass}
                    name="name"
                    placeholder="Greenwood High School"
                    type="text"
                  />
                  <FieldError name="name" />
                </label>
                <label className="block text-sm font-medium text-slate-300">
                  School code
                  <div className="mt-2 flex h-11 items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 text-sm font-semibold tracking-wider text-cyan-200">
                    {schoolCodeFromName(values.name, codeSuffix)}
                  </div>
                </label>
                <label className="block text-sm font-medium text-slate-300">
                  Status
                  <Field as="select" className={inputClass} name="status">
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </Field>
                  <FieldError name="status" />
                </label>
                <div className="flex gap-2">
                  <button
                    className={primaryButton}
                    disabled={isSubmitting}
                    type="submit"
                  >
                    {isSubmitting ? "Saving..." : "Add school"}
                  </button>
                  <button
                    className={secondaryButton}
                    disabled={isSubmitting}
                    onClick={() => setShowAdd(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                </div>
              </Form>
            )}
          </Formik>
        </section>
      ) : null}

      <section>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-semibold text-white">Schools</h2>
          <span className="text-sm text-slate-400">
            {schools.length} {schools.length === 1 ? "school" : "schools"}
          </span>
        </div>

        {schools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] px-6 py-14 text-center">
            <h3 className="font-semibold text-white">No schools yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              Add your first school to start managing accounts, subscriptions,
              and school settings.
            </p>
            <button
              className={`${primaryButton} mt-5`}
              onClick={() => {
                setCodeSuffix(generateCodeSuffix());
                setShowAdd(true);
              }}
              type="button"
            >
              Add school
            </button>
          </div>
        ) : (
          <div className="grid gap-5 xl:grid-cols-2">
            {schools.map((school) => (
              <article
                className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md"
                key={school.id}
              >
                {editingId === school.id ? (
                  <Formik<SchoolFormValues>
                    initialValues={{
                      name: school.name,
                      status: school.status,
                    }}
                    validationSchema={schoolSchema}
                    onSubmit={async (values, { setSubmitting }) => {
                      try {
                        const result = await updateSchool({
                          id: school.id,
                          ...values,
                        });

                        if (result.error) {
                          showError(result.error);
                          return;
                        }

                        showConfirmation("School updated");
                        setEditingId(null);
                      } catch {
                        showError("Could not update the school. Try again.");
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                  >
                    {({ isSubmitting }) => (
                      <Form className="space-y-4" noValidate>
                        <label className="block text-sm font-medium text-slate-300">
                          School name
                          <Field
                            className={inputClass}
                            name="name"
                            type="text"
                          />
                          <FieldError name="name" />
                        </label>
                        <label className="block text-sm font-medium text-slate-300">
                          Status
                          <Field
                            as="select"
                            className={inputClass}
                            name="status"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </Field>
                          <FieldError name="status" />
                        </label>
                        <p className="text-xs text-slate-500">
                          Code{" "}
                          <span className="font-mono text-cyan-200/80">
                            {school.code}
                          </span>
                        </p>
                        <div className="flex gap-2">
                          <button
                            className={primaryButton}
                            disabled={isSubmitting}
                            type="submit"
                          >
                            {isSubmitting ? "Saving..." : "Save changes"}
                          </button>
                          <button
                            className={secondaryButton}
                            disabled={isSubmitting}
                            onClick={() => setEditingId(null)}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      </Form>
                    )}
                  </Formik>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-semibold text-white">
                          {school.name}
                        </h3>
                        <p className="mt-1 truncate font-mono text-xs text-cyan-200/80">
                          {school.code}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                          school.status === "active"
                            ? "bg-emerald-300/10 text-emerald-200 ring-emerald-300/20"
                            : "bg-slate-300/10 text-slate-300 ring-slate-300/20"
                        }`}
                      >
                        {school.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <dl className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-white/10 bg-slate-950/30 px-3 py-2.5">
                        <dt className="text-xs text-slate-400">
                          Linked accounts
                        </dt>
                        <dd className="mt-0.5 text-lg font-semibold text-white">
                          {school.accountCount}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-slate-950/30 px-3 py-2.5">
                        <dt className="text-xs text-slate-400">Added</dt>
                        <dd className="mt-0.5 text-sm font-medium text-slate-200">
                          {school.createdAtLabel}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
                      <button
                        className={secondaryButton}
                        disabled={pending}
                        onClick={() => setEditingId(school.id)}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        className="inline-flex h-11 items-center justify-center rounded-xl border border-rose-300/20 bg-rose-300/10 px-5 text-sm font-semibold text-rose-200 transition hover:bg-rose-300/20 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={pending}
                        onClick={() => handleDelete(school)}
                        type="button"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
