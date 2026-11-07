"use client";

import { FormEvent, useEffect, useState } from "react";
import jsPDF from "jspdf";

import {
  getSchoolRollSlipDetails,
  saveStudentAccount,
  uploadStudentPhotoAction,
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
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [classId, setClassId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [portalPassword, setPortalPassword] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | undefined>();
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const storedStudents = readStoredData<SchoolStudent[]>(studentsStorageKey, []).map(
      (student) => ({
        ...student,
        portalPassword: student.portalPassword ?? generateStudentPassword(),
      }),
    );
    // The browser-only storage must be loaded after the first identical server/client render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStudents(storedStudents);
    setClasses(readStoredData(classesStorageKey, defaultClasses));
    setHydrated(true);
  }, []);

  const selectedClass = classes.find((classGroup) => classGroup.id === classId);

  const openNewStudentForm = () => {
    setEditingStudentId(null);
    setName("");
    setEmail("");
    setClassId("");
    setPortalPassword(generateStudentPassword());
    setPhotoUrl(undefined);
    setError("");
    setIsFormOpen(true);
  };

  const openEditStudentForm = (student: SchoolStudent) => {
    setEditingStudentId(student.id);
    setName(student.name);
    setEmail(student.email);
    setClassId(student.classId);
    setPortalPassword(student.portalPassword);
    setPhotoUrl(student.photoUrl);
    setError("");
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setError("");
  };

  const saveStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (!cleanName || !cleanEmail || !classId) {
      setError("Name, email, and class are all required.");
      return;
    }

    if (!selectedClass) {
      setError("Choose a valid class for this student.");
      return;
    }

    const existingStudent = students.find((student) => student.id === editingStudentId);
    let generatedRollNumber: string;
    try {
      generatedRollNumber =
        existingStudent?.classId === classId
          ? existingStudent.rollNumber
          : nextRollNumber(selectedClass, students, editingStudentId);
    } catch (generationError) {
      setError(
        generationError instanceof Error
          ? generationError.message
          : "Could not generate a roll number.",
      );
      return;
    }

    const nextStudent: SchoolStudent = {
      id: editingStudentId ?? `student-${crypto.randomUUID()}`,
      name: cleanName,
      email: cleanEmail,
      rollNumber: generatedRollNumber,
      classId,
      portalPassword: portalPassword || generateStudentPassword(),
      ...(photoUrl ? { photoUrl } : {}),
    };
    if (!editingStudentId) {
      const accountResult = await saveStudentAccount({
        name: cleanName,
        email: cleanEmail,
        rollNumber: generatedRollNumber,
        classId,
        password: nextStudent.portalPassword,
      });
      if (accountResult.error) {
        setError(accountResult.error);
        return;
      }
    }

    const nextStudents = editingStudentId
      ? students.map((student) =>
          student.id === editingStudentId ? nextStudent : student,
        )
      : [...students, nextStudent];

    setStudents(nextStudents);
    window.localStorage.setItem(studentsStorageKey, JSON.stringify(nextStudents));
    closeForm();
  };

  const visibleStudents = students.filter(
    (student) => selectedClassId === "all" || student.classId === selectedClassId,
  );

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  const downloadCredentialsPdf = () => {
    if (!visibleStudents.length) {
      setError("There are no students in the selected class.");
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
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(15);
    pdf.text(student.name, 75, 116);
    pdf.setFontSize(20);
    pdf.text(student.rollNumber, 75, 136);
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

  const downloadReportCard = async (student: SchoolStudent) => {
    const studentClass = classes.find((classGroup) => classGroup.id === student.classId);
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    pdf.setFillColor(248, 250, 252);
    pdf.rect(0, 0, 210, 297, "F");
    pdf.setFillColor(7, 17, 31);
    pdf.rect(0, 0, 210, 34, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(18);
    pdf.text("STUDENT REPORT CARD", 20, 17);
    pdf.setFontSize(9);
    pdf.setTextColor(165, 243, 252);
    pdf.text("Academic performance summary", 20, 25);

    if (student.photoUrl) {
      try {
        const photoResponse = await fetch(student.photoUrl);
        if (photoResponse.ok) {
          const photoBlob = await photoResponse.blob();
          const photoDataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Could not read student photo."));
            reader.readAsDataURL(photoBlob);
          });
          pdf.addImage(photoDataUrl, "JPEG", 160, 42, 30, 30);
        }
      } catch {
        // The report remains usable if the remote photo cannot be fetched.
      }
    }

    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(13);
    pdf.text(student.name, 20, 52);
    pdf.setFontSize(10);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Roll number: ${student.rollNumber}`, 20, 60);
    pdf.text(`Class: ${studentClass ? `${studentClass.name} - Section ${studentClass.section}` : "—"}`, 20, 67);

    pdf.setTextColor(7, 17, 31);
    pdf.setFontSize(11);
    pdf.text("Remarks", 20, 88);
    pdf.setDrawColor(203, 213, 225);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(20, 93, 170, 25, 2, 2, "FD");
    pdf.setTextColor(71, 85, 105);
    pdf.setFontSize(9);
    pdf.text("Satisfactory performance. Continue working consistently.", 26, 107);

    pdf.setTextColor(7, 17, 31);
    pdf.setFontSize(11);
    pdf.text("Grading scheme", 20, 133);
    const gradingRows = [
      ["A+", "90 - 100%", "Outstanding"],
      ["A", "80 - 89%", "Excellent"],
      ["B", "70 - 79%", "Very good"],
      ["C", "60 - 69%", "Good"],
      ["D", "50 - 59%", "Satisfactory"],
      ["F", "Below 50%", "Needs improvement"],
    ];
    const columnX = [20, 55, 105];
    pdf.setFillColor(7, 17, 31);
    pdf.rect(20, 139, 170, 8, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(8);
    ["Grade", "Percentage", "Description"].forEach((label, index) => pdf.text(label, columnX[index], 144));
    gradingRows.forEach((row, index) => {
      const y = 147 + index * 8;
      if (index % 2 === 0) {
        pdf.setFillColor(241, 245, 249);
        pdf.rect(20, y, 170, 8, "F");
      }
      pdf.setTextColor(51, 65, 85);
      row.forEach((value, valueIndex) => pdf.text(value, columnX[valueIndex], y + 5));
    });
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(8);
    pdf.text("This report card is generated by Quizora.", 20, 205);
    pdf.save(`quizora-report-card-${student.rollNumber}.pdf`);
    showConfirmation(`Report card downloaded for ${student.name}.`);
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
                        <button className="mr-3 rounded-lg border border-emerald-300/30 bg-emerald-300/10 px-3 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-300/20 hover:text-white" onClick={() => downloadReportCard(student)} title="Generate one-page report card" type="button">Report card</button>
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

      {isFormOpen ? (
        <div
          aria-labelledby="student-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <form
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
            onSubmit={saveStudent}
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
                <input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60" onChange={(event) => setName(event.target.value)} placeholder="e.g. Sara Ahmed" value={name} />
              </label>
              <label className="block text-sm font-medium text-slate-200">
                Email address
                <input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60" onChange={(event) => setEmail(event.target.value)} placeholder="e.g. sara@example.com" type="email" value={email} />
              </label>
              <label className="block text-sm font-medium text-slate-200">
                Class
                <select className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setClassId(event.target.value)} value={classId}>
                  <option className="bg-slate-900" value="">Select a class</option>
                  {classes.map((classGroup) => (
                    <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                      {classGroup.name} — Section {classGroup.section}
                    </option>
                  ))}
                </select>
              </label>
              {selectedClass ? (
                <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-3 text-sm text-cyan-100">
                  <p>Subjects automatically assigned: {selectedClass.subjects.join(", ")}</p>
                  <p className="mt-1 text-xs text-cyan-200/70">
                    Roll number will be generated automatically in sequence, starting with{" "}
                    {nextRollNumber(selectedClass, students, editingStudentId)}.
                  </p>
                </div>
              ) : null}
              <div className="rounded-xl border border-white/10 bg-slate-950/25 p-3">
                <label className="block text-sm font-medium text-slate-200">
                  Student picture
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    className="mt-2 block w-full text-sm text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-300/15 file:px-3 file:py-2 file:font-semibold file:text-cyan-100 hover:file:bg-cyan-300/25"
                    disabled={isUploadingPhoto}
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      setError("");
                      setIsUploadingPhoto(true);
                      const formData = new FormData();
                      formData.set("photo", file);
                      const result = await uploadStudentPhotoAction(formData);
                      setIsUploadingPhoto(false);
                      if (result.error || !result.photoUrl) {
                        setError(result.error ?? "Could not upload the student photo.");
                        return;
                      }
                      setPhotoUrl(result.photoUrl);
                    }}
                    type="file"
                  />
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  {isUploadingPhoto
                    ? "Uploading picture..."
                    : photoUrl
                      ? "Picture uploaded. It will be printed on the report card."
                      : "PNG, JPG, or WebP up to 5 MB."}
                </p>
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt={`${name} preview`} className="mt-3 h-16 w-16 rounded-lg object-cover ring-1 ring-cyan-300/30" src={photoUrl} />
                ) : null}
              </div>
              <label className="block text-sm font-medium text-slate-200">
                Portal password
                <input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 font-mono text-white outline-none focus:border-cyan-300/60" onChange={(event) => setPortalPassword(event.target.value)} value={portalPassword} />
                <span className="mt-1 block text-xs text-slate-500">Give this password to the student with their roll number.</span>
              </label>
            </div>

            {error ? <p className="mt-4 rounded-lg border border-red-300/20 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}

            <div className="mt-8 flex justify-end gap-3">
              <button className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white" onClick={closeForm} type="button">Cancel</button>
              <button className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200" type="submit">
                {editingStudentId ? "Save changes" : "Create student"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
