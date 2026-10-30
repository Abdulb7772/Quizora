"use client";

import { FormEvent, useRef, useState } from "react";

import {
  classesStorageKey,
  defaultClasses,
  defaultTeachers,
  normalizeTeachers,
  readStoredData,
  teachersStorageKey,
  type SchoolClass,
  type SchoolTeacher,
} from "@/lib/school-admin-data";

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<SchoolTeacher[]>(() =>
    normalizeTeachers(readStoredData(teachersStorageKey, defaultTeachers)),
  );
  const [classGroups] = useState<SchoolClass[]>(() =>
    readStoredData(classesStorageKey, defaultClasses),
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [classId, setClassId] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [error, setError] = useState("");
  const nextTeacherId = useRef(1);

  const selectedClass = classGroups.find((classGroup) => classGroup.id === classId);

  const openNewTeacherForm = () => {
    setEditingTeacherId(null);
    setName("");
    setEmail("");
    setClassId("");
    setSubjects([]);
    setError("");
    setIsFormOpen(true);
  };

  const openEditTeacherForm = (teacher: SchoolTeacher) => {
    setEditingTeacherId(teacher.id);
    setName(teacher.name);
    setEmail(teacher.email);
    setClassId(teacher.classId);
    setSubjects(teacher.subjects);
    setError("");
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setError("");
  };

  const selectClass = (nextClassId: string) => {
    setClassId(nextClassId);
    setSubjects([]);
  };

  const saveTeacher = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    const cleanSubjects = subjects.map((item) => item.trim()).filter(Boolean);

    if (!cleanName || !cleanEmail || !classId || !cleanSubjects.length) {
      setError("Name, email, class, and at least one subject are all required.");
      return;
    }

    if (!selectedClass || cleanSubjects.some((item) => !selectedClass.subjects.includes(item))) {
      setError("Choose only subjects that are assigned to the selected class.");
      return;
    }

    const duplicateAssignment = teachers.some(
      (teacher) =>
        teacher.id !== editingTeacherId &&
        teacher.classId === classId &&
        teacher.subjects.some((teacherSubject) =>
          cleanSubjects.some(
            (selectedSubject) =>
              teacherSubject.toLowerCase() === selectedSubject.toLowerCase(),
          ),
        ),
    );

    if (duplicateAssignment) {
      setError("One of these class subjects is already assigned to another teacher.");
      return;
    }

    const nextTeacher: SchoolTeacher = {
      id: editingTeacherId ?? `teacher-new-${nextTeacherId.current++}`,
      name: cleanName,
      email: cleanEmail,
      classId,
      subjects: cleanSubjects,
    };

    const nextTeachers = editingTeacherId
      ? teachers.map((teacher) =>
          teacher.id === editingTeacherId ? nextTeacher : teacher,
        )
      : [...teachers, nextTeacher];
    setTeachers(nextTeachers);
    window.localStorage.setItem(teachersStorageKey, JSON.stringify(nextTeachers));
    closeForm();
  };

  const deleteTeacher = (teacherId: string) => {
    const nextTeachers = teachers.filter((teacher) => teacher.id !== teacherId);
    setTeachers(nextTeachers);
    window.localStorage.setItem(teachersStorageKey, JSON.stringify(nextTeachers));
  };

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
        <button
          className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
          onClick={openNewTeacherForm}
          type="button"
        >
          + Add new teacher
        </button>
      </div>

      {teachers.length ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {teachers.map((teacher) => {
            const teacherClass = classGroups.find(
              (classGroup) => classGroup.id === teacher.classId,
            );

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
                  <span className="rounded-full bg-emerald-300/10 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                    Assigned
                  </span>
                </div>
                <div className="mt-5 rounded-xl border border-white/10 bg-slate-950/30 p-3">
                  <p className="text-xs uppercase tracking-wider text-slate-500">Assignment</p>
                  <p className="mt-1 font-semibold text-white">{teacher.subjects.join(", ")}</p>
                  <p className="mt-1 text-sm text-slate-400">
                    {teacherClass
                      ? `${teacherClass.name} — Section ${teacherClass.section}`
                      : "Class unavailable"}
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

      {isFormOpen ? (
        <div
          aria-labelledby="teacher-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <form
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
            onSubmit={saveTeacher}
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
                  A class and at least one of that class&apos;s subjects are required.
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
                <input
                  className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  value={name}
                />
              </label>
              <label className="block text-sm font-medium text-slate-200">
                Email address
                <input
                  className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="e.g. ayesha@example.com"
                  type="email"
                  value={email}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-200">
                  Class
                  <select
                    className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60"
                    onChange={(event) => selectClass(event.target.value)}
                    value={classId}
                  >
                    <option className="bg-slate-900" value="">
                      Select a class
                    </option>
                    {classGroups.map((classGroup) => (
                      <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                        {classGroup.name} — Section {classGroup.section}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-200">
                  Subjects
                  <select
                    className="mt-2 h-32 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2 text-white outline-none focus:border-cyan-300/60 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!selectedClass}
                    multiple
                    onChange={(event) =>
                      setSubjects(
                        Array.from(event.target.selectedOptions, (option) => option.value),
                      )
                    }
                    value={subjects}
                  >
                    {selectedClass ? (
                      selectedClass.subjects.map((classSubject) => (
                        <option className="bg-slate-900" key={classSubject} value={classSubject}>
                          {classSubject}
                        </option>
                      ))
                    ) : (
                      <option className="bg-slate-900" value="">Select a class first</option>
                    )}
                  </select>
                  <span className="mt-1 block text-xs text-slate-500">
                    Hold Ctrl (Windows) or Command (Mac) to select multiple.
                  </span>
                </label>
              </div>
            </div>

            {error ? (
              <p className="mt-4 rounded-lg border border-red-300/20 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                {error}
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
                className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200"
                type="submit"
              >
                {editingTeacherId ? "Save changes" : "Create teacher"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
