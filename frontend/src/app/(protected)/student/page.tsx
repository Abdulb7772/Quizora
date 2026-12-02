"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

import {
  readStoredData,
  studentsStorageKey,
  type SchoolStudent,
} from "@/lib/school-admin-data";
import {
  teacherAssessmentsStorageKey,
  teacherMcqsStorageKey,
  type TeacherAssessment,
  type TeacherMcq,
} from "@/lib/teacher-data";
import { loadStudentAssessmentData } from "./actions";

export default function StudentDashboardPage() {
  const { data: session } = useSession();
  const [student, setStudent] = useState<Pick<SchoolStudent, "name" | "rollNumber" | "classId"> | null>(null);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [mcqs, setMcqs] = useState<TeacherMcq[]>([]);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const students = readStoredData<SchoolStudent[]>(studentsStorageKey, []);
      const localStudent =
        students.find(
          (item) =>
            item.rollNumber.toUpperCase() === session?.user.rollNumber?.toUpperCase(),
        ) ??
        students.find(
          (item) => item.email.toLowerCase() === session?.user.email?.toLowerCase(),
        ) ??
        null;
      const localAssessments = readStoredData<TeacherAssessment[]>(teacherAssessmentsStorageKey, []);
      const localMcqs = readStoredData<TeacherMcq[]>(teacherMcqsStorageKey, []);
      const result = await loadStudentAssessmentData();
      if (cancelled) return;
      if (result.error) {
        setLoadError(result.error);
        setStudent(null);
        setAssessments([]);
        setMcqs([]);
        return;
      }

      setLoadError("");
      if (result.source === "local") {
        setStudent(localStudent);
        setAssessments(localAssessments);
        setMcqs(localMcqs);
      } else {
        setStudent(result.student);
        setAssessments(result.assessments);
        setMcqs(result.mcqs);
      }
    };
    void load().catch((error: unknown) => {
      if (!cancelled) {
        setLoadError(error instanceof Error ? error.message : "Could not load student assessments.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user.email, session?.user.rollNumber]);

  const activeAssessments = assessments.filter(
    (assessment) => assessment.active && (!student || assessment.classId === student.classId),
  );
  return (
    <div className="mx-auto max-w-5xl">
      {loadError ? <p className="mb-6 text-sm font-semibold text-red-400" role="alert">{loadError}</p> : null}
      <section className="grid gap-6 md:grid-cols-2">
        {activeAssessments.map((assessment) => (
          <Link
            className="group relative isolate overflow-hidden rounded-3xl border border-cyan-200/15 bg-gradient-to-br from-slate-800/95 via-indigo-950/80 to-cyan-950/70 p-7 shadow-[0_24px_70px_rgba(2,8,23,0.55)] transition duration-300 hover:-translate-y-1 hover:border-cyan-200/40 hover:shadow-[0_30px_90px_rgba(6,182,212,0.18)]"
            href={`/student/tests?mode=exam&assessmentId=${encodeURIComponent(assessment.id)}`}
            key={assessment.id}
          >
            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 -z-10 h-48 w-48 rounded-full bg-cyan-300/10 blur-3xl transition group-hover:bg-cyan-300/20" />
            <div className="flex items-start justify-between gap-4">
              <span className="rounded-full border border-emerald-200/20 bg-emerald-200/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-200">
                Active {assessment.kind}
              </span>
              <span className="rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2 text-xs font-semibold text-cyan-100">
                {mcqs.filter((mcq) => mcq.assessmentId === assessment.id).length} MCQs
              </span>
            </div>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-white transition group-hover:text-cyan-100">
              {assessment.title}
            </h2>
            <p className="mt-2 text-sm text-slate-300">{assessment.subject}</p>
            <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
              <span className="text-sm text-slate-400">{assessment.durationMinutes ?? 45} minutes</span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-4 py-2.5 text-sm font-bold text-slate-950 transition group-hover:bg-white">
                Open assessment <span aria-hidden="true">→</span>
              </span>
            </div>
          </Link>
        ))}
        {!activeAssessments.length ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-8 text-center text-sm text-slate-400 md:col-span-2">
            No active tests or papers are available right now.
          </div>
        ) : null}
        <Link className="group rounded-3xl border border-indigo-200/15 bg-gradient-to-br from-slate-900/90 to-indigo-950/70 p-7 shadow-[0_24px_70px_rgba(2,8,23,0.4)] transition duration-300 hover:-translate-y-1 hover:border-indigo-200/35 hover:shadow-[0_30px_90px_rgba(99,102,241,0.16)]" href="/student/tests?mode=taken">
          <span className="rounded-full border border-indigo-200/20 bg-indigo-200/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-200">History</span>
          <h2 className="mt-6 text-2xl font-bold tracking-tight text-white">Already taken tests</h2>
          <p className="mt-2 text-sm text-slate-400">Review your submitted attempts and scores.</p>
          <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-200">View history <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span></span>
        </Link>
      </section>
    </div>
  );
}
