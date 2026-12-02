"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  defaultTeachers,
  normalizeTeachers,
  readStoredData,
  teachersStorageKey,
  type SchoolTeacher,
} from "@/lib/school-admin-data";

export default function TeacherCredentialsPage() {
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    queueMicrotask(() => {
      setTeachers(normalizeTeachers(readStoredData(teachersStorageKey, defaultTeachers)));
    });
  }, []);

  const togglePassword = (teacherId: string) => {
    setRevealedIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (nextIds.has(teacherId)) {
        nextIds.delete(teacherId);
      } else {
        nextIds.add(teacherId);
      }
      return nextIds;
    });
  };

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-amber-200">Access</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Teacher login credentials</h1>
          <p className="mt-2 text-slate-400">
            View the email and password each teacher uses to access the teacher workspace.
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
          const isRevealed = revealedIds.has(teacher.id);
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
                  <p className="text-xs uppercase tracking-wider text-slate-500">Password</p>
                  <p className="mt-1 font-mono text-sm text-amber-200">
                    {teacher.portalPassword
                      ? isRevealed
                        ? teacher.portalPassword
                        : "••••••••"
                      : "Not configured"}
                  </p>
                </div>
              </div>
              {teacher.portalPassword ? (
                <button
                  className="mt-4 w-full rounded-xl border border-amber-200/20 bg-amber-200/10 px-3 py-2.5 text-sm font-semibold text-amber-100 transition hover:bg-amber-200/20"
                  onClick={() => togglePassword(teacher.id)}
                  type="button"
                >
                  {isRevealed ? "Hide password" : "Show password"}
                </button>
              ) : null}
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
