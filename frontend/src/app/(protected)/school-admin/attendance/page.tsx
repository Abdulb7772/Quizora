"use client";

import { useEffect, useState } from "react";

import { loadSchoolAdminAttendanceReport } from "./actions";
import {
  AttendanceReport,
  type AttendanceClassReport,
} from "@/components/attendance-report";

type SchoolAttendanceRecord = {
  date: string;
  savedAt: string;
  classId: string;
  className: string;
  section: string;
  students: Array<{
    studentId: string;
    name: string;
    rollNumber: string;
    status: "present" | "absent" | "leave";
  }>;
};

export default function SchoolAdminAttendancePage() {
  const [reports, setReports] = useState<AttendanceClassReport[]>([]);
  const [records, setRecords] = useState<SchoolAttendanceRecord[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [view, setView] = useState<"records" | "report">("records");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadSchoolAdminAttendanceReport().then((result) => {
      if (result.error) {
        setError(result.error);
      } else {
        setReports(result.reports);
        setRecords(result.records);
      }
    }).catch((loadError: unknown) => {
      console.error("Attendance reports could not be loaded:", loadError);
      setError("Attendance reports could not be loaded.");
    }).finally(() => setLoading(false));
  }, []);
  const visibleReports = reports.filter(
    (report) => selectedClassId === "all" || report.id === selectedClassId,
  );
  const visibleRecords = records.filter(
    (record) => selectedClassId === "all" || record.classId === selectedClassId,
  );

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
        School records
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Attendance reports</h1>
      <p className="mt-2 text-slate-400">
        Class summaries and each student’s attendance percentage. Days marked on leave are excluded.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <select
          className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
          onChange={(event) => setSelectedClassId(event.target.value)}
          value={selectedClassId}
        >
          <option value="all">All classes</option>
          {reports.map((report) => (
            <option key={report.id} value={report.id}>
              {report.name} — Section {report.section}
            </option>
          ))}
        </select>
        <div className="flex rounded-xl border border-white/10 p-1">
          {(["records", "report"] as const).map((nextView) => (
            <button
              className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize ${view === nextView ? "bg-cyan-300 text-slate-950" : "text-slate-300 hover:bg-white/5"}`}
              key={nextView}
              onClick={() => setView(nextView)}
              type="button"
            >
              {nextView === "records" ? "Daily records" : "Class report"}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/10 p-4 text-sm text-rose-100" role="alert">
          {error}
        </p>
      ) : loading ? (
        <p className="mt-6 text-sm text-slate-400">Loading attendance reports...</p>
      ) : (
        <div className="mt-6">
          {view === "report" ? (
            <AttendanceReport reports={visibleReports} />
          ) : visibleRecords.length ? (
            <div className="space-y-4">
              {visibleRecords.map((record) => (
                <article
                  className="rounded-2xl border border-white/10 bg-white/[0.05] p-5"
                  key={`${record.classId}-${record.date}`}
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2 className="font-semibold text-white">
                      {record.className} — Section {record.section}
                    </h2>
                    <p className="text-sm text-cyan-100">
                      {new Date(`${record.date}T00:00:00`).toLocaleDateString()}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Saved {record.savedAt ? new Date(record.savedAt).toLocaleString() : "time unavailable"}
                  </p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {record.students.map((student) => (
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
          ) : (
            <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
              No attendance records have been saved for this class.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
