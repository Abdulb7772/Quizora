"use client";

import { ErrorMessage, Field, FieldArray, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import * as Yup from "yup";

import {
  deleteSchoolAdminRecord,
  loadSchoolAdminRecords,
  saveSchoolAdminRecord,
} from "@/app/(protected)/school-admin/data-actions";
import type { SchoolClass } from "@/lib/school-admin-data";
import { showError } from "@/lib/toast";
import { textField } from "@/lib/validation";

type ClassFormValues = {
  name: string;
  section: string;
  subjects: string[];
};

const classSchema = Yup.object({
  name: textField("Class name", 60),
  section: textField("Section", 10),
  subjects: Yup.array()
    .of(
      Yup.string()
        .trim()
        .min(1, "Subject cannot be empty.")
        .max(60, "Subject must be 60 characters or less.")
        .required("Subject is required."),
    )
    .min(1, "Add at least one subject.")
    .test(
      "unique",
      "Each subject can only be added once.",
      (subjects = []) => {
        const normalized = subjects
          .map((subject) => subject.trim().toLowerCase())
          .filter(Boolean);
        return new Set(normalized).size === normalized.length;
      },
    ),
});

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60";

export default function ClassesPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<ClassFormValues | null>(null);

  useEffect(() => {
    void loadSchoolAdminRecords({ entity: "classes" }).then((result) => {
      if (result.error) {
        showError(result.error);
      } else {
        setClasses(
          result.records.map((record) => ({
            id: String(record.id),
            name: String(record.name ?? ""),
            section: String(record.section ?? ""),
            subjects: Array.isArray(record.subjects)
              ? record.subjects.map(String)
              : [],
          })),
        );
      }
      setHydrated(true);
    }).catch((error: unknown) => {
      console.error("School classes could not be loaded:", error);
      showError("School classes could not be loaded.");
      setHydrated(true);
    });
  }, []);

  const openNewClassForm = () => {
    setEditingClassId(null);
    setFormValues({ name: "", section: "", subjects: [""] });
  };

  const openEditClassForm = (classGroup: SchoolClass) => {
    setEditingClassId(classGroup.id);
    setFormValues({
      name: classGroup.name,
      section: classGroup.section,
      subjects: classGroup.subjects.length ? classGroup.subjects : [""],
    });
  };

  const closeForm = () => {
    setFormValues(null);
  };

  const deleteClass = async (classId: string) => {
    const result = await deleteSchoolAdminRecord({ entity: "classes", id: classId });
    if (result.error) {
      showError(result.error);
      return;
    }
    const nextClasses = classes.filter((classGroup) => classGroup.id !== classId);
    setClasses(nextClasses);
  };

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Academics
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Manage classes</h1>
          <p className="mt-2 text-slate-400">
            Create classes, organize sections, and assign their subjects in one place.
          </p>
        </div>
        <button
          className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
          onClick={openNewClassForm}
          type="button"
        >
          + Add new class
        </button>
      </div>

      {classes.length ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {classes.map((classGroup) => (
            <article
              className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md"
              key={classGroup.id}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                    Section {classGroup.section}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold text-white">{classGroup.name}</h2>
                </div>
                <span className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold text-cyan-200">
                  {classGroup.subjects.length}{" "}
                  {classGroup.subjects.length === 1 ? "subject" : "subjects"}
                </span>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {classGroup.subjects.map((subject) => (
                  <span
                    className="rounded-lg border border-white/10 bg-slate-950/30 px-3 py-1.5 text-sm text-slate-300"
                    key={subject}
                  >
                    {subject}
                  </span>
                ))}
              </div>
              <div className="mt-6 flex items-center gap-3 border-t border-white/10 pt-4">
                <button
                  className="text-sm font-semibold text-cyan-200 transition hover:text-white"
                  onClick={() => openEditClassForm(classGroup)}
                  type="button"
                >
                  Manage subjects
                </button>
                <button
                  aria-label={`Delete ${classGroup.name} section ${classGroup.section}`}
                  className="ml-auto text-sm text-slate-400 transition hover:text-red-300"
                  onClick={() => deleteClass(classGroup.id)}
                  type="button"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center backdrop-blur-md">
          <h2 className="text-lg font-semibold text-white">No classes yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Add your first class and assign its subjects to get started.
          </p>
          <button
            className="mt-5 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20"
            onClick={openNewClassForm}
            type="button"
          >
            Add your first class
          </button>
        </div>
      )}

      {formValues ? (
        <div
          aria-labelledby="class-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <Formik<ClassFormValues>
            initialValues={formValues}
            validationSchema={classSchema}
            onSubmit={async (values, { setStatus, setSubmitting }) => {
              const cleanName = values.name.trim();
              const cleanSection = values.section.trim();
              const cleanSubjects = values.subjects
                .map((subject) => subject.trim())
                .filter(Boolean);

              const duplicateClass = classes.some(
                (classGroup) =>
                  classGroup.id !== editingClassId &&
                  classGroup.name.toLowerCase() === cleanName.toLowerCase() &&
                  classGroup.section.toLowerCase() === cleanSection.toLowerCase(),
              );

              if (duplicateClass) {
                setStatus("That class and section already exists.");
                setSubmitting(false);
                return;
              }

              const nextClass: SchoolClass = {
                id: editingClassId ?? `class-${crypto.randomUUID()}`,
                name: cleanName,
                section: cleanSection,
                subjects: cleanSubjects,
              };

              const result = await saveSchoolAdminRecord({
                entity: "classes",
                record: nextClass,
              });
              if (result.error) {
                setStatus(result.error);
                setSubmitting(false);
                return;
              }
              const nextClasses = editingClassId
                ? classes.map((classGroup) =>
                    classGroup.id === editingClassId ? nextClass : classGroup,
                  )
                : [...classes, nextClass];
              setClasses(nextClasses);
              setSubmitting(false);
              setFormValues(null);
            }}
          >
            {({ isSubmitting, status, values, setFieldValue }) => (
              <Form
                className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
                noValidate
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
                      Class setup
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold text-white" id="class-form-title">
                      {editingClassId ? "Manage class" : "Add new class"}
                    </h2>
                    <p className="mt-2 text-sm text-slate-400">
                      Add the subjects students will study in this class.
                    </p>
                  </div>
                  <button
                    aria-label="Close class form"
                    className="rounded-lg px-2 text-2xl text-slate-400 hover:text-white"
                    onClick={closeForm}
                    type="button"
                  >
                    ×
                  </button>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_9rem]">
                  <label className="text-sm font-medium text-slate-200">
                    Class name
                    <Field
                      className={fieldClass}
                      name="name"
                      placeholder="e.g. Class 8"
                    />
                    <ErrorMessage name="name">
                      {(message) => (
                        <span className="mt-1 block text-xs text-rose-300" role="alert">
                          {message}
                        </span>
                      )}
                    </ErrorMessage>
                  </label>
                  <label className="text-sm font-medium text-slate-200">
                    Section
                    <Field
                      className={fieldClass}
                      name="section"
                      placeholder="e.g. A"
                    />
                    <ErrorMessage name="section">
                      {(message) => (
                        <span className="mt-1 block text-xs text-rose-300" role="alert">
                          {message}
                        </span>
                      )}
                    </ErrorMessage>
                  </label>
                </div>

                <FieldArray name="subjects">
                  {({ push, remove }) => (
                    <div className="mt-6">
                      <div className="flex items-center justify-between gap-3">
                        <label className="text-sm font-medium text-slate-200">
                          Subjects
                        </label>
                        <button
                          className="text-sm font-semibold text-cyan-200 hover:text-white"
                          onClick={() => push("")}
                          type="button"
                        >
                          + Add subject
                        </button>
                      </div>
                      <div className="mt-2 space-y-3">
                        {values.subjects.map((_, index) => (
                          <div className="flex gap-2" key={`subject-${index}`}>
                            <div className="w-full">
                              <Field
                                aria-label={`Subject ${index + 1}`}
                                className="w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                                name={`subjects.${index}`}
                                placeholder="e.g. Mathematics"
                              />
                              <ErrorMessage name={`subjects.${index}`}>
                                {(message) => (
                                  <span
                                    className="mt-1 block text-xs text-rose-300"
                                    role="alert"
                                  >
                                    {message}
                                  </span>
                                )}
                              </ErrorMessage>
                            </div>
                            <button
                              aria-label={`Remove subject ${index + 1}`}
                              className="rounded-xl border border-white/10 px-3 text-slate-400 hover:border-red-300/30 hover:text-red-300"
                              onClick={() => {
                                if (values.subjects.length === 1) {
                                  setFieldValue("subjects.0", "");
                                  return;
                                }
                                remove(index);
                              }}
                              type="button"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                      <ErrorMessage name="subjects">
                        {(message) => (
                          <span className="mt-2 block text-xs text-rose-300" role="alert">
                            {message}
                          </span>
                        )}
                      </ErrorMessage>
                    </div>
                  )}
                </FieldArray>

                {status ? (
                  <p className="mt-4 rounded-lg border border-red-300/20 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">
                    {status}
                  </p>
                ) : null}

                <div className="mt-8 flex justify-end gap-3">
                  <button
                    className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
                    onClick={closeForm}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-60"
                    disabled={isSubmitting}
                    type="submit"
                  >
                    {editingClassId ? "Save changes" : "Create class"}
                  </button>
                </div>
              </Form>
            )}
          </Formik>
        </div>
      ) : null}
    </div>
  );
}
