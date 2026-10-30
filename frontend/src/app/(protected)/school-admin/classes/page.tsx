"use client";

import { FormEvent, useState } from "react";

import {
  classesStorageKey,
  defaultClasses,
  readStoredData,
  type SchoolClass,
} from "@/lib/school-admin-data";

export default function ClassesPage() {
  const [classes, setClasses] = useState<SchoolClass[]>(() =>
    readStoredData(classesStorageKey, defaultClasses),
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [subjects, setSubjects] = useState<string[]>([""]);
  const [error, setError] = useState("");

  const openNewClassForm = () => {
    setEditingClassId(null);
    setClassName("");
    setSection("");
    setSubjects([""]);
    setError("");
    setIsFormOpen(true);
  };

  const openEditClassForm = (classGroup: SchoolClass) => {
    setEditingClassId(classGroup.id);
    setClassName(classGroup.name);
    setSection(classGroup.section);
    setSubjects(classGroup.subjects.length ? classGroup.subjects : [""]);
    setError("");
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setError("");
  };

  const updateSubject = (index: number, value: string) => {
    setSubjects((currentSubjects) =>
      currentSubjects.map((subject, subjectIndex) =>
        subjectIndex === index ? value : subject,
      ),
    );
  };

  const addSubjectField = () => setSubjects((currentSubjects) => [...currentSubjects, ""]);

  const removeSubjectField = (index: number) => {
    setSubjects((currentSubjects) => {
      const nextSubjects = currentSubjects.filter((_, subjectIndex) => subjectIndex !== index);
      return nextSubjects.length ? nextSubjects : [""];
    });
  };

  const saveClass = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = className.trim();
    const cleanSection = section.trim();
    const cleanSubjects = subjects.map((subject) => subject.trim()).filter(Boolean);

    if (!cleanName || !cleanSection) {
      setError("Enter a class name and section.");
      return;
    }

    if (!cleanSubjects.length) {
      setError("Add at least one subject to this class.");
      return;
    }

    const duplicateSubject = cleanSubjects.find(
      (subject, index) =>
        cleanSubjects.findIndex(
          (candidate) => candidate.toLowerCase() === subject.toLowerCase(),
        ) !== index,
    );

    if (duplicateSubject) {
      setError("Each subject can only be added once.");
      return;
    }

    const duplicateClass = classes.some(
      (classGroup) =>
        classGroup.id !== editingClassId &&
        classGroup.name.toLowerCase() === cleanName.toLowerCase() &&
        classGroup.section.toLowerCase() === cleanSection.toLowerCase(),
    );

    if (duplicateClass) {
      setError("That class and section already exists.");
      return;
    }

    const nextClass: SchoolClass = {
      id: editingClassId ?? `class-${Date.now()}`,
      name: cleanName,
      section: cleanSection,
      subjects: cleanSubjects,
    };

    const nextClasses = editingClassId
      ? classes.map((classGroup) =>
          classGroup.id === editingClassId ? nextClass : classGroup,
        )
      : [...classes, nextClass];
    setClasses(
      editingClassId
        ? nextClasses
        : nextClasses,
    );
    window.localStorage.setItem(classesStorageKey, JSON.stringify(nextClasses));
    closeForm();
  };

  const deleteClass = (classId: string) => {
    const nextClasses = classes.filter((classGroup) => classGroup.id !== classId);
    setClasses(nextClasses);
    window.localStorage.setItem(classesStorageKey, JSON.stringify(nextClasses));
  };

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

      {isFormOpen ? (
        <div
          aria-labelledby="class-form-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <form
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"
            onSubmit={saveClass}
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
                <input
                  className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                  onChange={(event) => setClassName(event.target.value)}
                  placeholder="e.g. Class 8"
                  value={className}
                />
              </label>
              <label className="text-sm font-medium text-slate-200">
                Section
                <input
                  className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                  onChange={(event) => setSection(event.target.value)}
                  placeholder="e.g. A"
                  value={section}
                />
              </label>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-slate-200">Subjects</label>
                <button
                  className="text-sm font-semibold text-cyan-200 hover:text-white"
                  onClick={addSubjectField}
                  type="button"
                >
                  + Add subject
                </button>
              </div>
              <div className="mt-2 space-y-3">
                {subjects.map((subject, index) => (
                  <div className="flex gap-2" key={`subject-${index}`}>
                    <input
                      aria-label={`Subject ${index + 1}`}
                      className="w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60"
                      onChange={(event) => updateSubject(index, event.target.value)}
                      placeholder="e.g. Mathematics"
                      value={subject}
                    />
                    <button
                      aria-label={`Remove subject ${index + 1}`}
                      className="rounded-xl border border-white/10 px-3 text-slate-400 hover:border-red-300/30 hover:text-red-300"
                      onClick={() => removeSubjectField(index)}
                      type="button"
                    >
                      ×
                    </button>
                  </div>
                ))}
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
                {editingClassId ? "Save changes" : "Create class"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
