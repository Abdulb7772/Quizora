"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import * as Yup from "yup";

import {
  getSchoolRollSlipDetails,
  saveStudentAccount,
} from "@/app/(protected)/school-admin/students/actions";
import { showConfirmation, showError } from "@/lib/toast";
import {
  classesStorageKey,
  defaultClasses,
  readStoredData,
  datesheetsStorageKey,
  generateStudentPassword,
  studentsStorageKey,
  type SchoolClass,
  type SchoolStudent,
  type DatesheetEntry,
} from "@/lib/school-admin-data";
import { emailField, loginPasswordField, nameField } from "@/lib/validation";

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60";

const studentSchema = Yup.object({
  name: nameField,
  email: emailField,
  classId: Yup.string()
    .trim()
    .max(80, "Class must be 80 characters or less.")
    .required("Choose a class."),
  portalPassword: loginPasswordField,
});

type StudentFormValues = {
  name: string;
  email: string;
  classId: string;
  portalPassword: string;
};

function classNumber(className: string) {
  const numericPart = className.match(/\d+/)?.[0] ?? "0";
  return numericPart.padStart(2, "0").slice(-2);
}

function sectionNumber(section: string) {
  const normalizedSection = section.trim().toUpperCase();
  const firstLetter = normalizedSection.charCodeAt(0);
  const numericSection = firstLetter >= 65 && firstLetter <= 90
    ? firstLetter - 64
    : Number.parseInt(normalizedSection, 10) || 1;

  return numericSection.toString().padStart(2, "0").slice(-2);
}

function nextRollNumber(
  classGroup: SchoolClass,
  students: SchoolStudent[],
  editingStudentId: string | null,
) {
  const prefix = `${classNumber(classGroup.name)}${sectionNumber(classGroup.section)}`;
  const sequenceNumbers = students
    .filter(
      (student) =>
        student.id !== editingStudentId &&
        student.classId === classGroup.id &&
        student.rollNumber.startsWith(prefix),
    )
    .map((student) => Number.parseInt(student.rollNumber.slice(-3), 10))
    .filter((sequence) => Number.isInteger(sequence));
  const nextSequence = Math.max(110, ...sequenceNumbers) + 1;

  if (nextSequence > 999) {
    throw new Error("This class has reached its roll number limit.");
  }

  return `${prefix}${nextSequence.toString().padStart(3, "0")}`;
}

export default function StudentsPage() {
  const [students, setStudents] = useState<SchoolStudent[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [hydrated, setHydrated] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<StudentFormValues | null>(null);
  const [selectedClassId, setSelectedClassId] = useState("all");

  useEffect(() => {
    const storedStudents = readStoredData<SchoolStudent[]>(studentsStorageKey, []).map(
      (student) => ({
        ...student,
        portalPassword: student.portalPassword ?? generateStudentPassword(),
      }),
    );
    // Load browser-only data after the deterministic first render.
    queueMicrotask(() => {
      setStudents(storedStudents);
      setClasses(readStoredData(classesStorageKey, defaultClasses));
      setHydrated(true);
    });
  }, []);

  const openNewStudentForm = () => {
    setEditingStudentId(null);
    setFormValues({
      name: "",
      email: "",
      classId: "",
      portalPassword: generateStudentPassword(),
    });
  };

  const openEditStudentForm = (student: SchoolStudent) => {
    setEditingStudentId(student.id);
    setFormValues({
      name: student.name,
      email: student.email,
      classId: student.classId,
      portalPassword: student.portalPassword,
    });
  };

  const closeForm = () => {
    setFormValues(null);
  };

  const visibleStudents = students.filter(
    (student) => selectedClassId === "all" || student.classId === selectedClassId,
  );

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  const downloadCredentialsPdf = () => {
    if (!visibleStudents.length) {
      showError("There are no students in the selected class.");
      return;
    }

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const classLabel =
      selectedClassId === "all"
        ? "All classes"
        : classes.find((classGroup) => classGroup.id === selectedClassId)?.name ?? "Selected class";
    pdf.setFontSize(18);
    pdf.text("Quizora Student Portal Credentials", 14, 16);
    pdf.setFontSize(10);
    pdf.text(`${classLabel} - Keep this document secure`, 14, 23);
    const columns = ["Student name", "Roll number", "Portal password", "Class"];
    const widths = [70, 42, 55, 75];
    let y = 34;
    pdf.setFillColor(8, 24, 48);
    pdf.setTextColor(255, 255, 255);
    pdf.rect(14, y - 6, 268, 9, "F");
    let x = 16;
    columns.forEach((column, index) => {
      pdf.text(column, x, y);
      x += widths[index];
    });
    pdf.setTextColor(20, 30, 45);
    y += 9;
    visibleStudents.forEach((student, index) => {
      if (y > 190) {
        pdf.addPage();
        y = 18;
      }
      if (index % 2 === 0) {
        pdf.setFillColor(241, 245, 249);
        pdf.rect(14, y - 6, 268, 9, "F");
      }
      const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
      x = 16;
      [student.name, student.rollNumber, student.portalPassword, studentClass ? `${studentClass.name} - ${studentClass.section}` : "Unknown"].forEach((value, valueIndex) => {
        pdf.text(value, x, y);
        x += widths[valueIndex];
      });
      y += 9;
    });
    pdf.save(`quizora-student-credentials-${selectedClassId}.pdf`);
  };

  const downloadStudentSlip = async (student: SchoolStudent) => {
    const schoolResult = await getSchoolRollSlipDetails();
    if (schoolResult.error || !schoolResult.school) {
      showError(schoolResult.error ?? "Could not load school details.");
      return;
    }

    const school = schoolResult.school;
    const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
    const datesheet = readStoredData<DatesheetEntry[]>(datesheetsStorageKey, [])
      .filter((entry) => entry.classId === student.classId)
      .sort((first, second) => first.date.localeCompare(second.date));
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    pdf.setFillColor(248, 250, 252);
    pdf.rect(0, 0, 210, 297, "F");
    pdf.setFillColor(7, 17, 31);
    pdf.rect(0, 0, 210, 58, "F");

    if (school.logoDataUrl) {
      try {
        pdf.addImage(school.logoDataUrl, "PNG", 20, 13, 30, 30);
      } catch {
        // Keep the slip usable when a stored logo format is unsupported by jsPDF.
      }
    }

    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(18);
    pdf.text(school.name, school.logoDataUrl ? 60 : 20, 24);
    pdf.setTextColor(103, 232, 249);
    pdf.setFontSize(10);
    pdf.text("ROLL NUMBER SLIP", school.logoDataUrl ? 60 : 20, 33);
    pdf.setTextColor(148, 163, 184);
    pdf.setFontSize(8);
    const schoolContact = [school.contactPhone, school.contactEmail]
      .filter(Boolean)
      .join("  ·  ");
    if (schoolContact) {
      pdf.text(schoolContact, school.logoDataUrl ? 60 : 20, 42);
    }

    pdf.setTextColor(7, 17, 31);
    pdf.setFontSize(16);
    pdf.text(studentClass?.name ?? "Class unavailable", 20, 78);
    pdf.setTextColor(71, 85, 105);
    pdf.setFontSize(10);
    pdf.text(`Section ${studentClass?.section ?? "—"}`, 20, 86);
    pdf.setDrawColor(34, 211, 238);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(20, 99, 170, 48, 4, 4, "FD");
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(10);
    pdf.text("Student", 30, 116);
    pdf.text("Roll number", 30, 136);
    pdf.text("Portal password", 30, 156);
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(15);
    pdf.text(student.name, 75, 116);
    pdf.setFontSize(20);
    pdf.text(student.rollNumber, 75, 136);
    pdf.setFontSize(14);
    pdf.text(student.portalPassword, 75, 156);
    pdf.setTextColor(71, 85, 105);
    pdf.setFontSize(10);
    pdf.text("Examination datesheet", 20, 171);
    let y = 184;
    datesheet.forEach((entry) => {
      pdf.setTextColor(30, 41, 59);
      const examDate = new Date(`${entry.date}T00:00:00`);
      const dateLabel = new Intl.DateTimeFormat("en", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(examDate);
      const dayLabel = new Intl.DateTimeFormat("en", {
        weekday: "short",
      }).format(examDate);
      pdf.text(`${dateLabel} · ${dayLabel}`, 25, y);
      pdf.text(entry.subject, 75, y);
      if (entry.startTime) {
        pdf.text(
          `${entry.startTime}${entry.endTime ? ` – ${entry.endTime}` : ""}`,
          145,
          y,
        );
      }
      y += 9;
    });
    if (!datesheet.length) {
      pdf.setTextColor(100, 116, 139);
      pdf.text("No papers have been scheduled yet.", 25, y);
    }
    pdf.setDrawColor(203, 213, 225);
    pdf.line(20, 260, 190, 260);
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(8);
    pdf.text("Please bring this slip to the examination hall.", 20, 269);
    pdf.save(`quizora-roll-slip-${student.rollNumber}.pdf`);
    showConfirmation(`Roll number slip downloaded for ${student.name}.`);
  };

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">People</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Manage students</h1>
          <p className="mt-2 text-slate-400">
            Add students and assign them to a class with its subjects automatically included.
          </p>
        </div>
        <button
          className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
          onClick={openNewStudentForm}
          type="button"
        >
          + Add new student
        </button>
      </div>

      {students.length ? (
        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
          <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Student credentials</h2>
              <p className="mt-1 text-sm text-slate-400">Download roll numbers and portal passwords for a selected class.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <select className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60" onChange={(event) => setSelectedClassId(event.target.value)} value={selectedClassId}>
                <option className="bg-slate-900" value="all">All classes</option>
                {classes.map((classGroup) => <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>{classGroup.name} — Section {classGroup.section}</option>)}
              </select>
              <button className="rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20" onClick={downloadCredentialsPdf} type="button">Download PDF</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                <tr><th className="px-5 py-4">Student</th><th className="px-5 py-4">Roll number</th><th className="px-5 py-4">Portal password</th><th className="px-5 py-4">Class</th><th className="px-5 py-4">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {visibleStudents.map((student) => {
                  const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
                  return (
                    <tr className="text-slate-300 transition hover:bg-white/[0.04]" key={student.id}>
                      <td className="px-5 py-4"><p className="font-semibold text-white">{student.name}</p><p className="mt-1 text-xs text-slate-500">{student.email}</p></td>
                      <td className="px-5 py-4 font-mono text-cyan-200">{student.rollNumber}</td>
                      <td className="px-5 py-4 font-mono text-amber-200">{student.portalPassword}</td>
                      <td className="px-5 py-4">{studentClass ? `${studentClass.name} — ${studentClass.section}` : "Class unavailable"}</td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <button className="mr-3 rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 hover:text-white" onClick={() => downloadStudentSlip(student)} title="Generate roll slip with the class datesheet" type="button">Download slip</button>
                        <button className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:text-white" onClick={() => openEditStudentForm(student)} type="button">Manage</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center backdrop-blur-md">
          <h2 className="text-lg font-semibold text-white">No students yet</h2>
          <p className="mt-2 text-sm text-slate-400">Add a student and assign a class to get started.</p>
          <button className="mt-5 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20" onClick={openNewStudentForm} type="button">Add your first student</button>
        </div>
      )}

      {formValues ? (
        <div
          aria-labelledby="student-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <Formik<StudentFormValues>
            initialValues={formValues}
            validationSchema={studentSchema}
            onSubmit={async (values, { setStatus, setSubmitting }) => {
              const cleanName = values.name.trim();
              const cleanEmail = values.email.trim();
              const selectedClass = classes.find(
                (classGroup) => classGroup.id === values.classId,
              );

              if (!selectedClass) {
                setStatus("Choose a valid class for this student.");
                setSubmitting(false);
                return;
              }

              const existingStudent = students.find(
                (student) => student.id === editingStudentId,
              );
              let generatedRollNumber: string;
              try {
                generatedRollNumber =
                  existingStudent?.classId === values.classId
                    ? existingStudent.rollNumber
                    : nextRollNumber(selectedClass, students, editingStudentId);
              } catch (generationError) {
                setStatus(
                  generationError instanceof Error
                    ? generationError.message
                    : "Could not generate a roll number.",
                );
                setSubmitting(false);
                return;
              }

              const nextStudent: SchoolStudent = {
                id: editingStudentId ?? `student-${crypto.randomUUID()}`,
                name: cleanName,
                email: cleanEmail,
                rollNumber: generatedRollNumber,
                classId: values.classId,
                portalPassword:
                  existingStudent?.portalPassword ?? values.portalPassword,
              };

              if (!editingStudentId) {
                const accountResult = await saveStudentAccount({
                  name: cleanName,
                  email: cleanEmail,
                  rollNumber: generatedRollNumber,
                  classId: values.classId,
                  password: nextStudent.portalPassword,
                });
                if (accountResult.error) {
                  setStatus(accountResult.error);
                  setSubmitting(false);
                  return;
                }
              }

              const nextStudents = editingStudentId
                ? students.map((student) =>
                    student.id === editingStudentId ? nextStudent : student,
                  )
                : [...students, nextStudent];

              setStudents(nextStudents);
              window.localStorage.setItem(
                studentsStorageKey,
                JSON.stringify(nextStudents),
              );
              setSubmitting(false);
              setFormValues(null);
            }}
          >
            {({ isSubmitting, status, values }) => {
              const selectedClass = classes.find(
                (classGroup) => classGroup.id === values.classId,
              );
              const existingStudent = students.find(
                (student) => student.id === editingStudentId,
              );
              let rollPreview = "";
              if (selectedClass) {
                rollPreview =
                  existingStudent?.classId === values.classId
                    ? existingStudent.rollNumber
                    : (() => {
                        try {
                          return nextRollNumber(
                            selectedClass,
                            students,
                            editingStudentId,
                          );
                        } catch (error) {
                          return error instanceof Error
                            ? error.message
                            : "Roll number unavailable.";
                        }
                      })();
              }

              return (
                <Form
                  className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
                  noValidate
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Student setup</p>
                      <h2 className="mt-2 text-2xl font-semibold text-white" id="student-form-title">
                        {editingStudentId ? "Manage student" : "Add new student"}
                      </h2>
                      <p className="mt-2 text-sm text-slate-400">
                        Assigning a class automatically assigns all of its subjects.
                      </p>
                    </div>
                    <button
                      aria-label="Close student form"
                      className="rounded-lg px-2 text-2xl text-slate-400 hover:text-white"
                      onClick={closeForm}
                      type="button"
                    >
                      ×
                    </button>
                  </div>

                  <div className="mt-6 space-y-4">
                    <label className="block text-sm font-medium text-slate-200">
                      Student name
                      <Field
                        className={fieldClass}
                        name="name"
                        placeholder="e.g. Sara Ahmed"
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
                        placeholder="e.g. sara@example.com"
                        type="email"
                      />
                      <ErrorMessage name="email">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    <label className="block text-sm font-medium text-slate-200">
                      Class
                      <Field as="select" className={fieldClass} name="classId">
                        <option className="bg-slate-900" value="">Select a class</option>
                        {classes.map((classGroup) => (
                          <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                            {classGroup.name} — Section {classGroup.section}
                          </option>
                        ))}
                      </Field>
                      <ErrorMessage name="classId">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    {selectedClass ? (
                      <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-3 text-sm text-cyan-100">
                        <p>Subjects automatically assigned: {selectedClass.subjects.join(", ")}</p>
                        <p className="mt-1 text-xs text-cyan-200/70">
                          Roll number will be generated automatically in sequence, starting with{" "}
                          {rollPreview}.
                        </p>
                        <p className="mt-2 text-xs text-cyan-200/70">
                          Login password is generated automatically and cannot be changed manually.
                        </p>
                        {!editingStudentId ? (
                          <p className="mt-2 font-mono text-sm text-amber-200">
                            Generated password: {values.portalPassword}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {status ? (
                    <p className="mt-4 rounded-lg border border-red-300/20 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">
                      {status}
                    </p>
                  ) : null}

                  <div className="mt-8 flex justify-end gap-3">
                    <button className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white" onClick={closeForm} type="button">Cancel</button>
                    <button className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-60" disabled={isSubmitting} type="submit">
                      {editingStudentId ? "Save changes" : "Create student"}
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
