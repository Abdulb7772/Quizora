export type AttendanceClassReport = {
  id: string;
  name: string;
  section: string;
  attendanceDays: number;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  students: Array<{
    studentId: string;
    name: string;
    rollNumber: string;
    presentDays: number;
    totalDays: number;
    leaveDays: number;
    percentage: number | null;
  }>;
};

export function AttendanceReport({
  reports,
}: {
  reports: AttendanceClassReport[];
}) {
  if (!reports.length) {
    return (
      <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
        No attendance records have been saved yet.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {reports.map((report) => {
        const totalMarks = report.presentCount + report.absentCount;
        const presentPercentage = totalMarks
          ? Math.round((report.presentCount / totalMarks) * 100)
          : 0;
        return (
          <article
            className="rounded-2xl border border-white/10 bg-white/[0.05] p-5"
            key={report.id}
          >
            <div className="flex flex-col gap-5 md:flex-row md:items-center">
              <div
                aria-label={
                  totalMarks
                    ? `${presentPercentage}% present, ${100 - presentPercentage}% absent, ${report.leaveCount} leave marks excluded`
                    : `No present or absent marks, ${report.leaveCount} leave marks excluded`
                }
                className="flex h-36 w-36 shrink-0 items-center justify-center self-center rounded-full md:self-auto"
                role="img"
                style={{
                  background:
                    totalMarks > 0
                      ? `conic-gradient(#6ee7b7 0% ${presentPercentage}%, #fda4af ${presentPercentage}% 100%)`
                      : "conic-gradient(#475569 0% 100%)",
                }}
              >
                <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-[#0b1830]">
                  <span className="text-xl font-bold text-white">
                    {totalMarks ? `${presentPercentage}%` : "—"}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">present</span>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-white">
                  {report.name} — Section {report.section}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {report.attendanceDays} attendance day{report.attendanceDays === 1 ? "" : "s"} recorded
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm">
                  <span className="text-emerald-200">Present: {report.presentCount}</span>
                  <span className="text-rose-200">Absent: {report.absentCount}</span>
                  <span className="text-amber-200">On leave: {report.leaveCount}</span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Leave days are excluded from attendance percentages.
                </p>
              </div>
            </div>
            <div className="mt-5 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-950/40 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Roll number</th>
                    <th className="px-4 py-3">Present days</th>
                    <th className="px-4 py-3">Leave days</th>
                    <th className="px-4 py-3">Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {report.students.map((student) => (
                    <tr key={student.studentId}>
                      <td className="px-4 py-3 font-medium text-white">{student.name}</td>
                      <td className="px-4 py-3 font-mono text-cyan-100">{student.rollNumber}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {student.presentDays} / {student.totalDays}
                      </td>
                      <td className="px-4 py-3 text-amber-200">{student.leaveDays}</td>
                      <td className="px-4 py-3 font-semibold text-cyan-100">
                        {student.percentage === null
                          ? student.leaveDays
                            ? "Leave only"
                            : "No records"
                          : `${student.percentage}%`}
                      </td>
                    </tr>
                  ))}
                  {!report.students.length ? (
                    <tr>
                      <td className="px-4 py-5 text-slate-400" colSpan={5}>
                        No students were included in the saved attendance records.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </article>
        );
      })}
    </div>
  );
}
