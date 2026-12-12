"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import {
  AttendanceReport,
  type AttendanceClassReport,
} from "@/components/attendance-report";
import type { SchoolClass, SchoolTeacher } from "@/lib/school-admin-data";
import {
  loadTeacherAttendanceHistory,
} from "./actions";
import { loadTeacherAssignmentContext } from "../tests/db-actions";

type AttendanceDay = {
  date: string;
  savedAt: string;
  records: Array<{
    studentId: string;
    name: string;
    rollNumber: string;
    status: "present" | "absent" | "leave";
  }>;
};

export default function TeacherAttendancePage() {
  const [report, setReport] = useState<AttendanceClassReport[]>([]);
  const [attendanceDays, setAttendanceDays] = useState<AttendanceDay[]>([]);
  const [classGroup, setClassGroup] = useState<SchoolClass | null>(null);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void Promise.all([
      loadTeacherAttendanceHistory(),
      loadTeacherAssignmentContext(),
    ]).then(([attendanceResult, contextResult]) => {
      if (attendanceResult.error || contextResult.error) {
        setError(attendanceResult.error ?? contextResult.error ?? "Could not load attendance.");
        return;
      }
      const activeClass = contextResult.classes[0] ?? null;
      setClassGroup(activeClass);
      setTeacher(contextResult.teacher);
      setAttendanceDays(attendanceResult.records);
      if (!activeClass) return;

      const studentStats = new Map<string, {
        name: string;
        rollNumber: string;
        presentDays: number;
        totalDays: number;
        leaveDays: number;
      }>();
      let presentCount = 0;
      let absentCount = 0;
      let leaveCount = 0;
      for (const day of attendanceResult.records) {
        for (const student of day.records) {
          const current = studentStats.get(student.studentId) ?? {
            name: student.name,
            rollNumber: student.rollNumber,
            presentDays: 0,
            totalDays: 0,
            leaveDays: 0,
          };
          if (student.status === "leave") {
            current.leaveDays += 1;
            leaveCount += 1;
          } else if (student.status === "present") {
            current.totalDays += 1;
            current.presentDays += 1;
            presentCount += 1;
          } else {
            current.totalDays += 1;
            absentCount += 1;
          }
          studentStats.set(student.studentId, current);
        }
      }
      setReport(attendanceResult.records.length
        ? [{
            id: activeClass.id,
            name: activeClass.name,
            section: activeClass.section,
            attendanceDays: attendanceResult.records.length,
            presentCount,
            absentCount,
            leaveCount,
            students: [...studentStats.entries()]
              .map(([studentId, stats]) => ({
                studentId,
                ...stats,
                percentage: stats.totalDays
                  ? Math.round((stats.presentDays / stats.totalDays) * 100)
                  : null,
              }))
              .sort((left, right) => left.rollNumber.localeCompare(right.rollNumber)),
          }]
        : []);
    }).catch((loadError: unknown) => {
      console.error("Teacher attendance records could not be loaded:", loadError);
      setError("Teacher attendance records could not be loaded.");
    }).finally(() => setLoading(false));
  }, []);

  const className = useMemo(
    () => classGroup && `${classGroup.name} — Section ${classGroup.section}`,
    [classGroup],
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Class register
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Attendance records</h1>
          <p className="mt-2 text-slate-400">
            {className ?? (teacher ? "Your assigned class" : "Class attendance history")}
          </p>
        </div>
        <Link
          className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-white"
          href="/teacher"
        >
          Back to dashboard
        </Link>
      </div>
      {error ? (
        <p className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/10 p-4 text-sm text-rose-100" role="alert">
          {error}
        </p>
      ) : loading ? (
        <p className="mt-6 text-sm text-slate-400">Loading attendance records...</p>
      ) : (
        <div className="mt-6 space-y-8">
          <AttendanceReport reports={report} />
          {attendanceDays.length ? (
            <section>
              <h2 className="mb-4 text-xl font-semibold text-white">Daily attendance</h2>
              <div className="space-y-4">
                {attendanceDays.map((day) => (
                  <article
                    className="rounded-2xl border border-white/10 bg-white/[0.05] p-5"
                    key={day.date}
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <h3 className="font-semibold text-white">
                        {new Date(`${day.date}T00:00:00`).toLocaleDateString()}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Saved {day.savedAt ? new Date(day.savedAt).toLocaleString() : "time unavailable"}
                      </p>
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {day.records.map((student) => (
                        <div
                          className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/20 px-3 py-2"
                          key={student.studentId}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-white">{student.name}</span>
                            <span className="font-mono text-xs text-slate-400">{student.rollNumber}</span>
                          </span>
                          <span className={`text-xs font-semibold ${
                            student.status === "present"
                              ? "text-emerald-200"
                              : student.status === "leave"
                                ? "text-amber-200"
                                : "text-rose-200"
                          }`}>
                            {student.status === "leave" ? "On leave" : student.status === "present" ? "Present" : "Absent"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
