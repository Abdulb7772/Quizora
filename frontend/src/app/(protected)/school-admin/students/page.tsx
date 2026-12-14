"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import * as Yup from "yup";

import {
  getSchoolRollSlipDetails,
  deleteSchoolStudent,
  loadSchoolAdminStudents,
  resetAllSchoolStudentPasswords,
  saveStudentAccount,
  uploadStudentPhoto,
} from "@/app/(protected)/school-admin/students/actions";
import { loadSchoolAdminRecords } from "@/app/(protected)/school-admin/data-actions";
import { showConfirmation, showError } from "@/lib/toast";
import {
  generateStudentPassword,
  type SchoolClass,
  type SchoolStudent,
  type DatesheetEntry,
} from "@/lib/school-admin-data";
import { emailField, loginPasswordField, nameField } from "@/lib/validation";

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60";

type RollSlipSchool = NonNullable<
  Awaited<ReturnType<typeof getSchoolRollSlipDetails>>["school"]
>;

async function prepareStudentPhoto(file: File) {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Choose a student photo smaller than 15 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1000 / bitmap.width, 1300 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo could not be prepared for upload.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.78),
    );
    if (!blob) throw new Error("Photo could not be prepared for upload.");
    if (blob.size > 900 * 1024) {
      throw new Error("This photo is still too large after compression. Choose a smaller image.");
    }
    return new File([blob], "student-photo.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

function renderStudentRollSlip(
  pdf: jsPDF,
  student: SchoolStudent,
  school: RollSlipSchool,
  studentImageDataUrl: string | null,
  studentClass: SchoolClass | undefined,
  datesheet: DatesheetEntry[],
) {
  pdf.setFillColor(248, 250, 252);
  pdf.rect(0, 0, 210, 297, "F");
  pdf.setFillColor(7, 17, 31);
  pdf.rect(0, 0, 210, 58, "F");

  if (school.logoDataUrl) {
    try {
      pdf.addImage(school.logoDataUrl, "PNG", 20, 13, 30, 30);
    } catch {
      // Unsupported school logo formats should not prevent the roll slip from rendering.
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
  pdf.roundedRect(20, 99, 170, 75, 4, 4, "FD");
  if (studentImageDataUrl) {
    pdf.addImage(studentImageDataUrl, "PNG", 30, 109, 36, 54);
  } else {
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(30, 109, 36, 54, 2, 2, "S");
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(8);
    pdf.text("Student photo", 48, 137, { align: "center" });
  }
  pdf.setTextColor(100, 116, 139);
  pdf.setFontSize(8);
  pdf.text("STUDENT", 77, 111);
  pdf.text("ROLL NUMBER", 77, 132);
  pdf.text("PORTAL PASSWORD", 77, 153);
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(12);
  pdf.text(pdf.splitTextToSize(student.name, 103), 77, 119);
  pdf.setFontSize(14);
  pdf.text(student.rollNumber, 77, 140);
  pdf.setFontSize(10);
  pdf.text(student.portalPassword || "Reset password to reveal", 77, 161);
  pdf.setTextColor(71, 85, 105);
  pdf.setFontSize(10);
  pdf.text("Examination datesheet", 20, 184);
  let y = 196;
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
}

function makeStudentSchema(editing: boolean) {
  return Yup.object({
    name: nameField,
    email: emailField,
    classId: Yup.string()
      .trim()
      .max(80, "Class must be 80 characters or less.")
      .required("Choose a class."),
    subjects: Yup.array()
      .of(Yup.string().required())
      .min(1, "Select at least one subject this student studies."),
    portalPassword: editing
      ? Yup.string()
          .max(128, "Password must be 128 characters or less.")
          .test(
            "optional-password",
            "A new password must be at least 8 characters.",
            (value) => !value || value.length >= 8,
          )
      : loginPasswordField,
    profileImageUrl: Yup.string().optional(),
  });
}

type StudentFormValues = {
  name: string;
  email: string;
  classId: string;
  subjects: string[];
  portalPassword: string;
  profileImageUrl: string;
};

export default function StudentsPage() {
  const [students, setStudents] = useState<SchoolStudent[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<StudentFormValues | null>(null);
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [resettingAll, setResettingAll] = useState(false);
  const [resetCredentials, setResetCredentials] = useState<
    Array<{ name: string; email: string; rollNumber: string; password: string }>
  >([]);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    void Promise.all([
      loadSchoolAdminStudents(),
      loadSchoolAdminRecords({ entity: "classes" }),
    ]).then(([studentResult, classResult]) => {
      if (studentResult.error) showError(studentResult.error);
      else {
        setStudents(studentResult.students);
      }
      if (classResult.error) showError(classResult.error);
      else {
        setClasses(classResult.records.map((record) => ({
          id: String(record.id),
          name: String(record.name ?? ""),
          section: String(record.section ?? ""),
          subjects: Array.isArray(record.subjects) ? record.subjects.map(String) : [],
        })));
      }
      setHydrated(true);
    }).catch((error: unknown) => {
      console.error("School student data could not be loaded:", error);
      showError("School student data could not be loaded.");
      setHydrated(true);
    });
  }, []);

  const openNewStudentForm = () => {
    setEditingStudentId(null);
    setFormValues({
      name: "",
      email: "",
      classId: "",
      subjects: [],
      portalPassword: generateStudentPassword(),
      profileImageUrl: "",
    });
  };

  const openEditStudentForm = (student: SchoolStudent) => {
    setEditingStudentId(student.id);
    setFormValues({
      name: student.name,
      email: student.email,
      classId: student.classId,
      subjects: student.subjects,
      portalPassword: student.portalPassword ?? "",
      profileImageUrl: student.profileImageUrl ?? "",
    });
  };

  const closeForm = () => {
    setFormValues(null);
  };

  const removeStudent = async (student: SchoolStudent) => {
    if (
      !window.confirm(
        `Remove ${student.name}'s student account? They will lose access, while their past assessment records are retained.`,
      )
    ) {
      return;
    }

    try {
      const result = await deleteSchoolStudent({ accountId: student.id });
      if (result.error) {
        showError(result.error);
        return;
      }
      setStudents((current) => current.filter((item) => item.id !== student.id));
      if (editingStudentId === student.id) closeForm();
      showConfirmation(`${student.name}'s account was removed.`);
    } catch (error) {
      console.error("Student account could not be removed:", error);
      showError("Student account could not be removed.");
    }
  };

  const resetAllPasswords = async () => {
    if (!window.confirm("Reset the password for every active student in your school? Their current passwords will stop working.")) {
      return;
    }
    setResettingAll(true);
    try {
      const result = await resetAllSchoolStudentPasswords();
      setResetCredentials(result.credentials);
      if (result.credentials.length) {
        const passwordsByEmail = new Map(
          result.credentials.map((credential) => [
            credential.email.toLowerCase(),
            credential.password,
          ]),
        );
        setStudents((current) =>
          current.map((student) => ({
            ...student,
            portalPassword:
              passwordsByEmail.get(student.email.toLowerCase()) ?? "",
          })),
        );
      }
      if (result.error) {
        showError(result.error);
      } else {
        showConfirmation("All active student passwords were reset. Copy or download the credentials now.");
      }
    } catch (error) {
      console.error("Student passwords could not be reset:", error);
      showError("Student passwords could not be reset.");
    } finally {
      setResettingAll(false);
    }
  };

  const visibleStudents = students.filter(
    (student) => selectedClassId === "all" || student.classId === selectedClassId,
  );

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  const downloadCredentialsPdf = async () => {
    if (!visibleStudents.length) {
      showError("There are no students in the selected class.");
      return;
    }

    setDownloadingAll(true);
    try {
      const datesheetResult = await loadSchoolAdminRecords({ entity: "datesheets" });
      if (datesheetResult.error) {
        showError(datesheetResult.error);
        return;
      }
      const datesheetEntries = datesheetResult.records.map<DatesheetEntry>((record) => ({
        id: String(record.id),
        termId: String(record.termId ?? ""),
        classId: String(record.classId ?? ""),
        date: String(record.date ?? ""),
        subject: String(record.subject ?? ""),
        startTime: String(record.startTime ?? ""),
        endTime: String(record.endTime ?? ""),
      }));
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      for (const [index, student] of visibleStudents.entries()) {
        const details = await getSchoolRollSlipDetails(student.id);
        if (details.error || !details.school) {
          showError(details.error ?? "Could not load school details for the roll slips.");
          return;
        }
        if (index > 0) pdf.addPage();
        const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
        const datesheet = datesheetEntries
          .filter(
            (entry) =>
              entry.classId === student.classId &&
              student.subjects.includes(entry.subject),
          )
          .sort((first, second) => first.date.localeCompare(second.date));
        renderStudentRollSlip(
          pdf,
          student,
          details.school,
          details.studentImageDataUrl,
          studentClass,
          datesheet,
        );
      }

      const classLabel =
        selectedClassId === "all"
          ? "All classes"
          : classes.find((classGroup) => classGroup.id === selectedClassId)?.name ?? "Selected class";
      const columns = ["Student name", "Roll number", "Portal password", "Class"];
      const widths = [70, 42, 55, 75];
      let rowIndex = 0;
      let y = 34;
      const addCredentialsTablePage = () => {
        pdf.addPage("a4", "landscape");
        pdf.setFontSize(18);
        pdf.setTextColor(8, 24, 48);
        pdf.text("Student credentials", 14, 16);
        pdf.setFontSize(10);
        pdf.text(`${classLabel} - Keep this document secure`, 14, 23);
        pdf.setFillColor(8, 24, 48);
        pdf.setTextColor(255, 255, 255);
        pdf.rect(14, 28, 268, 10, "F");
        let x = 16;
        columns.forEach((column, index) => {
          pdf.text(column, x, 35);
          x += widths[index];
        });
        pdf.setTextColor(20, 30, 45);
        y = 44;
      };
      addCredentialsTablePage();
      visibleStudents.forEach((student) => {
        if (y > 190) addCredentialsTablePage();
        if (rowIndex % 2 === 0) {
          pdf.setFillColor(241, 245, 249);
          pdf.rect(14, y - 6, 268, 9, "F");
        }
        const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
        let x = 16;
        [
          student.name,
          student.rollNumber,
          student.portalPassword || "Set password once",
          studentClass ? `${studentClass.name} - ${studentClass.section}` : "Unknown",
        ].forEach((value, valueIndex) => {
          pdf.text(pdf.splitTextToSize(value, widths[valueIndex] - 3), x, y);
          x += widths[valueIndex];
        });
        y += 9;
        rowIndex += 1;
      });
      pdf.save(`quizora-student-roll-slips-${selectedClassId}.pdf`);
      showConfirmation("Student roll slips and credentials table downloaded.");
    } catch (error) {
      console.error("Student roll slips could not be generated:", error);
      showError("Student roll slips could not be generated.");
    } finally {
      setDownloadingAll(false);
    }
  };

  const downloadStudentSlip = async (student: SchoolStudent) => {
    const schoolResult = await getSchoolRollSlipDetails(student.id);
    if (schoolResult.error || !schoolResult.school) {
      showError(schoolResult.error ?? "Could not load school details.");
      return;
    }

    const school = schoolResult.school;
    const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
    const datesheetResult = await loadSchoolAdminRecords({ entity: "datesheets" });
    if (datesheetResult.error) {
      showError(datesheetResult.error);
      return;
    }
    const datesheet = datesheetResult.records
      .map<DatesheetEntry>((record) => ({
        id: String(record.id),
        termId: String(record.termId ?? ""),
        classId: String(record.classId ?? ""),
        date: String(record.date ?? ""),
        subject: String(record.subject ?? ""),
        startTime: String(record.startTime ?? ""),
        endTime: String(record.endTime ?? ""),
      }))
      .filter(
        (entry) =>
          entry.classId === student.classId && student.subjects.includes(entry.subject),
      )
      .sort((first, second) => first.date.localeCompare(second.date));
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    renderStudentRollSlip(
      pdf,
      student,
      school,
      schoolResult.studentImageDataUrl,
      studentClass,
      datesheet,
    );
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
            Assign each student only the subjects they study, and manage their account access.
          </p>
        </div>
        <button
          className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
          onClick={openNewStudentForm}
          type="button"
        >
          + Add new student
        </button>
        <button
          className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm font-bold text-amber-100 transition hover:bg-amber-300/20 disabled:cursor-wait disabled:opacity-60"
          disabled={resettingAll || students.length === 0}
          onClick={() => void resetAllPasswords()}
          type="button"
        >
          {resettingAll ? "Resetting passwords..." : "Reset all passwords"}
        </button>
      </div>

      {resetCredentials.length ? (
        <section className="mt-6 rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-5">
          <h2 className="font-semibold text-amber-100">Updated student passwords</h2>
          <p className="mt-1 text-sm text-amber-100/70">
            Passwords are saved securely and remain the same across devices until changed by the school admin.
          </p>
          <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="sticky top-0 bg-slate-950 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Roll number</th>
                  <th className="px-4 py-3">New password</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {resetCredentials.map((credential) => (
                  <tr key={credential.email}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{credential.name}</p>
                      <p className="text-xs text-slate-400">{credential.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-cyan-100">{credential.rollNumber}</td>
                    <td className="px-4 py-3 font-mono text-amber-100">{credential.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {students.length ? (
        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
          <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Student credentials</h2>
              <p className="mt-1 text-sm text-slate-400">Current passwords stay the same on every device. Passwords for older accounts can be saved here after changing them once.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <select className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60" onChange={(event) => setSelectedClassId(event.target.value)} value={selectedClassId}>
                <option className="bg-slate-900" value="all">All classes</option>
                {classes.map((classGroup) => <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>{classGroup.name} — Section {classGroup.section}</option>)}
              </select>
              <button
                className="rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 disabled:cursor-wait disabled:opacity-60"
                disabled={downloadingAll}
                onClick={() => void downloadCredentialsPdf()}
                type="button"
              >
                {downloadingAll ? "Preparing roll slips..." : "Download all slips + table"}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">Roll number</th>
                  <th className="px-5 py-4">Portal password</th>
                  <th className="px-5 py-4">Class and subjects</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {visibleStudents.map((student) => {
                  const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
                  return (
                    <tr className="text-slate-300 transition hover:bg-white/[0.04]" key={student.id}>
                      <td className="px-5 py-4"><p className="font-semibold text-white">{student.name}</p><p className="mt-1 text-xs text-slate-500">{student.email}</p></td>
                      <td className="px-5 py-4 font-mono text-cyan-200">{student.rollNumber}</td>
                      <td className="px-5 py-4 font-mono text-amber-200">{student.portalPassword || "Set password once"}</td>
                      <td className="px-5 py-4">
                        <p>{studentClass ? `${studentClass.name} — ${studentClass.section}` : "Class unavailable"}</p>
                        <p className="mt-1 max-w-xs whitespace-normal text-xs text-slate-500">
                          {student.subjects.join(", ") || "No subjects assigned"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <button className="mr-3 rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/20 hover:text-white" onClick={() => downloadStudentSlip(student)} title="Generate roll slip with the class datesheet" type="button">Download slip</button>
                        <button className="mr-2 rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:text-white" onClick={() => openEditStudentForm(student)} type="button">Manage</button>
                        <button className="rounded-lg border border-rose-300/25 bg-rose-300/5 px-3 py-2 text-sm font-semibold text-rose-200 transition hover:bg-rose-300/15 hover:text-white" onClick={() => void removeStudent(student)} type="button">Delete</button>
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
            validationSchema={makeStudentSchema(Boolean(editingStudentId))}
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

              const accountResult = await saveStudentAccount({
                ...(editingStudentId ? { accountId: editingStudentId } : {}),
                name: cleanName,
                email: cleanEmail,
                classId: values.classId,
                subjects: values.subjects,
                ...(values.portalPassword ? { password: values.portalPassword } : {}),
                ...(values.profileImageUrl
                  ? { profileImageUrl: values.profileImageUrl }
                  : {}),
              });
              if (accountResult.error || !accountResult.id || !accountResult.rollNumber) {
                setStatus(accountResult.error ?? "The student account could not be saved.");
                setSubmitting(false);
                return;
              }
              const nextStudent: SchoolStudent = {
                id: accountResult.id,
                name: cleanName,
                email: cleanEmail,
                rollNumber: accountResult.rollNumber,
                classId: values.classId,
                subjects: values.subjects,
                portalPassword: values.portalPassword || existingStudent?.portalPassword,
                profileImageUrl: values.profileImageUrl || null,
              };

              const nextStudents = editingStudentId
                ? students.map((student) =>
                    student.id === editingStudentId ? nextStudent : student,
                  )
                : [...students, nextStudent];

              setStudents(nextStudents);
              setSubmitting(false);
              setFormValues(null);
            }}
          >
            {({ isSubmitting, status, values, setFieldValue, setStatus }) => {
              const selectedClass = classes.find(
                (classGroup) => classGroup.id === values.classId,
              );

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
                        Choose only the subjects this student is enrolled in.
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
                    <div className="rounded-xl border border-white/10 bg-slate-950/25 p-4">
                      <label className="block text-sm font-medium text-slate-200">
                        Student photo
                        <input
                          accept="image/png,image/jpeg,image/webp"
                          className="mt-2 block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-300/10 file:px-3 file:py-2 file:font-semibold file:text-cyan-100 hover:file:bg-cyan-300/20"
                          onChange={async (event) => {
                            const input = event.currentTarget;
                            const photo = input.files?.[0];
                            if (!photo) return;
                            setUploadingPhoto(true);
                            try {
                              const preparedPhoto = await prepareStudentPhoto(photo);
                              const result = await uploadStudentPhoto(preparedPhoto);
                              if (result.error || !result.secureUrl) {
                                setStatus(result.error ?? "Student photo upload failed.");
                                return;
                              }
                              await setFieldValue("profileImageUrl", result.secureUrl);
                              setStatus(undefined);
                            } catch (error) {
                              console.error("Student photo upload failed:", error);
                              setStatus(
                                error instanceof Error
                                  ? `Student photo upload failed: ${error.message}`
                                  : "Student photo upload failed.",
                              );
                            } finally {
                              input.value = "";
                              setUploadingPhoto(false);
                            }
                          }}
                          type="file"
                        />
                      </label>
                      {values.profileImageUrl ? (
                        <img
                          alt="Student photo preview"
                          className="mt-3 h-20 w-20 rounded-xl border border-white/10 object-cover"
                          src={values.profileImageUrl}
                        />
                      ) : null}
                    </div>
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
                      <select
                        className={fieldClass}
                        name="classId"
                        onChange={(event) => {
                          const nextClassId = event.currentTarget.value;
                          const nextClass = classes.find((item) => item.id === nextClassId);
                          void setFieldValue("classId", nextClassId);
                          void setFieldValue(
                            "subjects",
                            values.subjects.filter((subject) =>
                              nextClass?.subjects.includes(subject),
                            ),
                          );
                        }}
                        value={values.classId}
                      >
                        <option className="bg-slate-900" value="">Select a class</option>
                        {classes.map((classGroup) => (
                          <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                            {classGroup.name} — Section {classGroup.section}
                          </option>
                        ))}
                      </select>
                      <ErrorMessage name="classId">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    {selectedClass ? (
                      <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-3 text-sm text-cyan-100">
                        <fieldset className="space-y-2">
                          <legend className="font-semibold text-white">Subjects studied by this student</legend>
                          {selectedClass.subjects.length ? selectedClass.subjects.map((subject) => (
                            <label className="flex items-center gap-2 text-sm text-slate-200" key={subject}>
                              <input
                                checked={values.subjects.includes(subject)}
                                className="h-4 w-4 accent-cyan-300"
                                onChange={(event) => {
                                  const nextSubjects = event.currentTarget.checked
                                    ? [...values.subjects, subject]
                                    : values.subjects.filter((item) => item !== subject);
                                  void setFieldValue("subjects", nextSubjects);
                                }}
                                type="checkbox"
                              />
                              {subject}
                            </label>
                          )) : (
                            <p className="text-sm text-slate-400">Add subjects to this class first.</p>
                          )}
                          <ErrorMessage name="subjects">
                            {(message) => <span className="block text-xs text-rose-300" role="alert">{message}</span>}
                          </ErrorMessage>
                        </fieldset>
                        <p className="mt-1 text-xs text-cyan-200/70">
                          Roll number is assigned securely when the account is saved.
                        </p>
                        <label className="mt-2 block text-sm font-medium text-cyan-100" htmlFor="student-portal-password">
                          Portal password
                        </label>
                        <p className="mt-1 text-xs text-cyan-200/70">
                          This password stays the same across devices. Change it here only when needed.
                        </p>
                        <Field
                          autoComplete="off"
                          className={fieldClass}
                          id="student-portal-password"
                          name="portalPassword"
                          spellCheck={false}
                          type="text"
                        />
                        {!editingStudentId ? (
                          <p className="mt-2 font-mono text-sm text-amber-200">
                            Generated password: {values.portalPassword}
                          </p>
                        ) : (
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <span className="text-xs text-cyan-200/70">
                              {values.portalPassword ? "Generate a different password" : "Set a password"}
                            </span>
                            <button
                              className="text-xs font-semibold text-cyan-200 hover:text-white"
                              onClick={() => setFieldValue("portalPassword", generateStudentPassword())}
                              type="button"
                            >
                              Generate password
                            </button>
                          </div>
                        )}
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
                    <button className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-60" disabled={isSubmitting || uploadingPhoto} type="submit">
                      {uploadingPhoto ? "Uploading photo..." : editingStudentId ? "Save changes" : "Create student"}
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
