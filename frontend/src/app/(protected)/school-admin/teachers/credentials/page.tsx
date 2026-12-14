"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { loadSchoolAdminTeachers } from "@/app/(protected)/school-admin/teachers/actions";
import { loadSchoolAdminRecords } from "@/app/(protected)/school-admin/data-actions";
import type { SchoolClass, SchoolTeacher } from "@/lib/school-admin-data";
import { showError } from "@/lib/toast";

export default function TeacherCredentialsPage() {
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);

  useEffect(() => {
    void Promise.all([
      loadSchoolAdminTeachers(),
      loadSchoolAdminRecords({ entity: "classes" }),
    ]).then(([teacherResult, classResult]) => {
      if (teacherResult.error) showError(teacherResult.error);
      else setTeachers(teacherResult.teachers);
      if (classResult.error) showError(classResult.error);
      else {
        setClasses(classResult.records.map((record) => ({
          id: String(record.id),
          name: String(record.name ?? ""),
          section: String(record.section ?? ""),
          subjects: Array.isArray(record.subjects) ? record.subjects.map(String) : [],
        })));
      }
    }).catch((error: unknown) => {
      console.error("Teacher account data could not be loaded:", error);
      showError("Teacher account data could not be loaded.");
    });
  }, []);

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-amber-200">Access</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Teacher login credentials</h1>
          <p className="mt-2 text-slate-400">
            Review school-scoped login details and assignments. Passwords are never stored in readable form.
          </p>
        </div>
        <Link
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-cyan-300/10 hover:text-white"
          href="/school-admin/teachers"
        >
          ← Back to teachers
        </Link>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {teachers.map((teacher) => {
          const assignments = teacher.classAssignments?.length
            ? teacher.classAssignments
            : [{
                classId: teacher.classId,
                subjects: teacher.subjects,
                isClassTeacher: teacher.isClassTeacher ?? false,
              }];
          return (
            <article
              className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md"
              key={teacher.id}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Teacher access</p>
              <h2 className="mt-2 text-xl font-semibold text-white">{teacher.name}</h2>
              <div className="mt-5 space-y-3 rounded-xl border border-white/10 bg-slate-950/30 p-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Email</p>
                  <p className="mt-1 break-all text-sm text-slate-200">{teacher.email}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Assignment</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {assignments.map((assignment) => {
                      const teacherClass = classes.find((item) => item.id === assignment.classId);
                      return [
                        teacherClass
                          ? `${teacherClass.name} — Section ${teacherClass.section}`
                          : "Class unavailable",
                        assignment.subjects.join(", "),
                        assignment.isClassTeacher ? "Class teacher" : "",
                      ].filter(Boolean).join(" · ");
                    }).join(" | ") || "Not assigned"}
                  </p>
                </div>
                <p className="text-xs text-slate-400">
                  To reset this password, manage the teacher account.
                </p>
              </div>
            </article>
          );
        })}
        {!teachers.length ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center md:col-span-2 xl:col-span-3">
            <p className="font-semibold text-white">No teacher credentials yet</p>
            <p className="mt-2 text-sm text-slate-400">Create a teacher and assign a password first.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
