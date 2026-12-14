"use client";

import { ErrorMessage, Field, FieldArray, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import Link from "next/link";
import * as Yup from "yup";

import {
  deleteSchoolTeacher,
  loadSchoolAdminTeachers,
  saveTeacherAccount,
} from "@/app/(protected)/school-admin/teachers/actions";
import { loadSchoolAdminRecords } from "@/app/(protected)/school-admin/data-actions";
import {
  type SchoolClass,
  type SchoolTeacher,
} from "@/lib/school-admin-data";
import { showError } from "@/lib/toast";
import {
  emailField,
  nameField,
  optionalPasswordField,
  passwordField,
} from "@/lib/validation";

type TeacherFormValues = {
  name: string;
  email: string;
  portalPassword: string;
  classAssignments: Array<{
    classId: string;
    subjects: string[];
    isClassTeacher: boolean;
  }>;
};

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60";

function makeTeacherSchema(editing: boolean, classGroups: SchoolClass[]) {
  return Yup.object({
    name: nameField,
    email: emailField,
    portalPassword: editing ? optionalPasswordField : passwordField,
    classAssignments: Yup.array()
      .of(
        Yup.object({
          classId: Yup.string()
            .trim()
            .max(80, "Class must be 80 characters or less.")
            .required("Choose a class."),
          subjects: Yup.array()
            .of(Yup.string().trim().min(1, "Choose a subject."))
            .min(1, "Select at least one subject.")
            .test(
              "class-subjects",
              "Choose only subjects assigned to this class.",
              function (subjects = []) {
                const { classId } = this.parent as { classId: string };
                const classGroup = classGroups.find((item) => item.id === classId);
                return Boolean(
                  classGroup &&
                    subjects.every(
                      (subject) =>
                        typeof subject === "string" &&
                        classGroup.subjects.includes(subject),
                    ),
                );
              },
            ),
          isClassTeacher: Yup.boolean().required(),
        }),
      )
      .min(1, "Assign the teacher to at least one class.")
      .test(
        "unique-classes",
        "Choose each class only once.",
        (assignments = []) =>
          new Set(assignments.map((assignment) => assignment?.classId).filter(Boolean))
            .size === assignments.filter((assignment) => assignment?.classId).length,
      ),
  });
}

function getTeacherAssignments(teacher: SchoolTeacher) {
  return teacher.classAssignments?.length
    ? teacher.classAssignments
    : [{
        classId: teacher.classId,
        subjects: teacher.subjects,
        isClassTeacher: teacher.isClassTeacher ?? false,
      }];
}

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [classGroups, setClassGroups] = useState<SchoolClass[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<TeacherFormValues | null>(null);

  useEffect(() => {
    void Promise.all([
      loadSchoolAdminTeachers(),
      loadSchoolAdminRecords({ entity: "classes" }),
    ]).then(([teacherResult, classResult]) => {
      if (teacherResult.error) showError(teacherResult.error);
      else setTeachers(teacherResult.teachers);
      if (classResult.error) showError(classResult.error);
      else {
        setClassGroups(
          classResult.records.map((record) => ({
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
      console.error("School teacher data could not be loaded:", error);
      showError("School teacher data could not be loaded.");
      setHydrated(true);
    });
  }, []);

  const openNewTeacherForm = () => {
    setEditingTeacherId(null);
    setFormValues({
      name: "",
      email: "",
      portalPassword: "",
      classAssignments: [{ classId: "", subjects: [], isClassTeacher: false }],
    });
  };

  const openEditTeacherForm = (teacher: SchoolTeacher) => {
    setEditingTeacherId(teacher.id);
    setFormValues({
      name: teacher.name,
      email: teacher.email,
      portalPassword: teacher.portalPassword ?? "",
      classAssignments: getTeacherAssignments(teacher),
    });
  };

  const closeForm = () => {
    setFormValues(null);
  };

  const deleteTeacher = async (teacherId: string) => {
    const result = await deleteSchoolTeacher({ accountId: teacherId });
    if (result.error) {
      showError(result.error);
      return;
    }
    const nextTeachers = teachers.filter((teacher) => teacher.id !== teacherId);
    setTeachers(nextTeachers);
  };

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            People
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Manage teachers</h1>
          <p className="mt-2 text-slate-400">
            Add teachers and assign each one to a class and one of its subjects.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-bold text-cyan-100 transition hover:bg-cyan-300/20"
            href="/school-admin/teachers/credentials"
          >
            View login credentials
          </Link>
          <button
            className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
            onClick={openNewTeacherForm}
            type="button"
          >
            + Add new teacher
          </button>
        </div>
      </div>

      {teachers.length ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {teachers.map((teacher) => {
            const teacherAssignments = getTeacherAssignments(teacher);
            const teacherClasses = teacherAssignments.map((assignment) => {
              const classGroup = classGroups.find(
                (item) => item.id === assignment.classId,
              );
              return `${classGroup?.name ?? "Class unavailable"} — Section ${classGroup?.section ?? "—"}${assignment.isClassTeacher ? " (Class teacher)" : ""}`;
            });

            return (
              <article
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md"
                key={teacher.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                      Teacher
                    </p>
                    <h2 className="mt-2 truncate text-xl font-semibold text-white">
                      {teacher.name}
                    </h2>
                    <p className="mt-1 truncate text-sm text-slate-400">{teacher.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="rounded-full bg-emerald-300/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                      Assigned
                    </span>
                    {teacherAssignments.some((assignment) => assignment.isClassTeacher) ? (
                      <span className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold text-cyan-100">
                        Class teacher
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="mt-5 rounded-xl border border-white/10 bg-slate-950/30 p-3">
                  <p className="text-xs uppercase tracking-wider text-slate-500">Assignment</p>
                  <p className="mt-1 font-semibold text-white">
                    {teacherAssignments.map((assignment) => assignment.subjects.join(", ")).join(" · ")}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    {teacherClasses.join(" · ")}
                  </p>
                </div>
                <div className="mt-6 flex items-center gap-3 border-t border-white/10 pt-4">
                  <button
                    className="text-sm font-semibold text-cyan-200 transition hover:text-white"
                    onClick={() => openEditTeacherForm(teacher)}
                    type="button"
                  >
                    Manage assignment
                  </button>
                  <Link
                    className="text-sm font-semibold text-amber-200 transition hover:text-amber-100"
                    href="/school-admin/teachers/credentials"
                  >
                    View login
                  </Link>
                  <button
                    aria-label={`Delete ${teacher.name}`}
                    className="ml-auto text-sm text-slate-400 transition hover:text-red-300"
                    onClick={() => deleteTeacher(teacher.id)}
                    type="button"
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center backdrop-blur-md">
          <h2 className="text-lg font-semibold text-white">No teachers yet</h2>
          <p className="mt-2 text-sm text-slate-400">
            Add a teacher and assign them to a class subject to get started.
          </p>
          <button
            className="mt-5 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20"
            onClick={openNewTeacherForm}
            type="button"
          >
            Add your first teacher
          </button>
        </div>
      )}

      {formValues ? (
        <div
          aria-labelledby="teacher-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <Formik<TeacherFormValues>
            initialValues={formValues}
            validationSchema={makeTeacherSchema(
              editingTeacherId !== null,
              classGroups,
            )}
            onSubmit={async (values, { setStatus, setSubmitting }) => {
              const cleanName = values.name.trim();
              const cleanEmail = values.email.trim();
              const cleanPassword = values.portalPassword.trim();
              const cleanAssignments = values.classAssignments.map((assignment) => ({
                classId: assignment.classId,
                subjects: assignment.subjects.map((item) => item.trim()).filter(Boolean),
                isClassTeacher: assignment.isClassTeacher,
              }));

              const duplicateAssignment = teachers.some((teacher) => {
                if (teacher.id === editingTeacherId) return false;
                return cleanAssignments.some((selected) =>
                  getTeacherAssignments(teacher).some(
                    (existing) =>
                      existing.classId === selected.classId &&
                      existing.subjects.some((teacherSubject) =>
                        selected.subjects.some(
                          (selectedSubject) =>
                            teacherSubject.toLowerCase() ===
                            selectedSubject.toLowerCase(),
                        ),
                      ),
                  ),
                );
              });

              if (duplicateAssignment) {
                setStatus(
                  "One of these class subjects is already assigned to another teacher.",
                );
                setSubmitting(false);
                return;
              }
              const duplicateClassTeacher = teachers.some(
                (teacher) =>
                  teacher.id !== editingTeacherId &&
                  cleanAssignments.some(
                    (selected) =>
                      selected.isClassTeacher &&
                      getTeacherAssignments(teacher).some(
                        (existing) =>
                          existing.classId === selected.classId &&
                          existing.isClassTeacher,
                      ),
                  ),
              );
              if (duplicateClassTeacher) {
                setStatus("This class already has a class teacher. Edit that teacher's assignment first.");
                setSubmitting(false);
                return;
              }

              const existingTeacher = teachers.find(
                (teacher) => teacher.id === editingTeacherId,
              );
              const accountResult = await saveTeacherAccount({
                accountId: existingTeacher?.accountId,
                name: cleanName,
                email: cleanEmail,
                classAssignments: cleanAssignments,
                ...(cleanPassword ? { password: cleanPassword } : {}),
              });
              if (accountResult.error) {
                setStatus(accountResult.error);
                setSubmitting(false);
                return;
              }

              const nextTeacher: SchoolTeacher = {
                id: accountResult.id ?? existingTeacher?.id ?? "",
                accountId: accountResult.id ?? existingTeacher?.accountId,
                name: cleanName,
                email: cleanEmail,
                classId: cleanAssignments[0]?.classId ?? "",
                subjects: cleanAssignments[0]?.subjects ?? [],
                isClassTeacher: cleanAssignments[0]?.isClassTeacher ?? false,
                classAssignments: cleanAssignments,
                portalPassword: cleanPassword || existingTeacher?.portalPassword,
              };

              const nextTeachers = editingTeacherId
                ? teachers.map((teacher) =>
                    teacher.id === editingTeacherId ? nextTeacher : teacher,
                  )
                : [...teachers, nextTeacher];
              setTeachers(nextTeachers);
              setSubmitting(false);
              setFormValues(null);
            }}
          >
            {({ isSubmitting, status, setFieldValue, values }) => {
              return (
                <Form
                  className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
                  noValidate
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
                        Teacher setup
                      </p>
                      <h2 className="mt-2 text-2xl font-semibold text-white" id="teacher-form-title">
                        {editingTeacherId ? "Manage teacher" : "Add new teacher"}
                      </h2>
                      <p className="mt-2 text-sm text-slate-400">
                        Add one or more class assignments and choose which classes this teacher leads.
                      </p>
                    </div>
                    <button
                      aria-label="Close teacher form"
                      className="rounded-lg px-2 text-2xl text-slate-400 hover:text-white"
                      onClick={closeForm}
                      type="button"
                    >
                      ×
                    </button>
                  </div>

                  <div className="mt-6 space-y-4">
                    <label className="block text-sm font-medium text-slate-200">
                      Teacher name
                      <Field
                        className={fieldClass}
                        name="name"
                        placeholder="e.g. Ayesha Khan"
                      />
                      <ErrorMessage name="name">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    <label className="block text-sm font-medium text-slate-200">
                      Email address
                      <Field
                        className={fieldClass}
                        name="email"
                        placeholder="e.g. ayesha@example.com"
                        type="email"
                      />
                      <ErrorMessage name="email">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    <label className="block text-sm font-medium text-slate-200">
                      Login password
                      <Field
                        className={`${fieldClass} font-mono`}
                        name="portalPassword"
                        placeholder={
                          editingTeacherId
                            ? "Leave blank to keep current password"
                            : "At least 8 characters with a letter and number"
                        }
                        type="password"
                      />
                      <span className="mt-1 block text-xs text-slate-500">
                        The teacher will use this password with their email on the teacher login page.
                      </span>
                      <ErrorMessage name="portalPassword">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    <FieldArray name="classAssignments">
                      {({ push, remove }) => (
                        <div className="space-y-4">
                          {values.classAssignments.map((assignment, index) => {
                            const selectedClass = classGroups.find(
                              (classGroup) => classGroup.id === assignment.classId,
                            );
                            return (
                              <section
                                className="rounded-xl border border-white/10 bg-slate-950/25 p-4"
                                key={index}
                              >
                                <div className="mb-3 flex items-center justify-between">
                                  <p className="text-sm font-semibold text-cyan-100">
                                    Class assignment {index + 1}
                                  </p>
                                  {values.classAssignments.length > 1 ? (
                                    <button
                                      className="text-xs font-semibold text-rose-200 hover:text-white"
                                      onClick={() => remove(index)}
                                      type="button"
                                    >
                                      Remove
                                    </button>
                                  ) : null}
                                </div>
                                <label className="block text-sm font-medium text-slate-200">
                                  Class
                                  <Field
                                    as="select"
                                    className={fieldClass}
                                    name={`classAssignments.${index}.classId`}
                                    onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
                                      setFieldValue(`classAssignments.${index}.classId`, event.target.value);
                                      setFieldValue(`classAssignments.${index}.subjects`, []);
                                    }}
                                  >
                                    <option className="bg-slate-900" value="">Select a class</option>
                                    {classGroups.map((classGroup) => (
                                      <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                                        {classGroup.name} — Section {classGroup.section}
                                      </option>
                                    ))}
                                  </Field>
                                  <ErrorMessage name={`classAssignments.${index}.classId`}>
                                    {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                                  </ErrorMessage>
                                </label>
                                <label className="mt-4 block text-sm font-medium text-slate-200">
                                  Subjects
                                  <Field
                                    as="select"
                                    className={`${fieldClass} h-28 py-2 disabled:cursor-not-allowed disabled:opacity-50`}
                                    disabled={!selectedClass}
                                    multiple
                                    name={`classAssignments.${index}.subjects`}
                                    onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
                                      setFieldValue(
                                        `classAssignments.${index}.subjects`,
                                        Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                                      );
                                    }}
                                  >
                                    {selectedClass?.subjects.map((classSubject) => (
                                      <option className="bg-slate-900" key={classSubject} value={classSubject}>
                                        {classSubject}
                                      </option>
                                    ))}
                                  </Field>
                                  <span className="mt-1 block text-xs text-slate-500">
                                    Hold Ctrl (Windows) or Command (Mac) to select multiple.
                                  </span>
                                  <ErrorMessage name={`classAssignments.${index}.subjects`}>
                                    {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                                  </ErrorMessage>
                                </label>
                                <label className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-slate-950/25 p-3 text-sm text-slate-200">
                                  <Field
                                    className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-300"
                                    name={`classAssignments.${index}.isClassTeacher`}
                                    type="checkbox"
                                  />
                                  <span>
                                    <span className="block font-semibold">Appoint as class teacher</span>
                                    <span className="mt-1 block text-xs text-slate-400">
                                      Each class can have only one class teacher.
                                    </span>
                                  </span>
                                </label>
                              </section>
                            );
                          })}
                          <ErrorMessage name="classAssignments">
                            {(message) => <span className="block text-xs text-rose-300" role="alert">{message}</span>}
                          </ErrorMessage>
                          <button
                            className="rounded-lg border border-cyan-300/30 px-3 py-2 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/10"
                            onClick={() => push({ classId: "", subjects: [], isClassTeacher: false })}
                            type="button"
                          >
                            + Add another class
                          </button>
                        </div>
                      )}
                    </FieldArray>
                  </div>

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
                      {editingTeacherId ? "Save changes" : "Create teacher"}
                    </button>
                  </div>
                </Form>
              );
            }}
          </Formik>
        </div>
      ) : null}
    </div>
  );
}
