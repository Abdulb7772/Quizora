"use server";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { getDatabase } from "@/lib/db/mongodb";

export async function loadSchoolAdminAttendanceReport() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", reports: [], records: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: "Attendance reports are unavailable without a database.",
      reports: [],
      records: [],
    };
  }

  const database = await getDatabase();
  const [classes, students, attendanceRecords] = await Promise.all([
    new SchoolAdminModel(database).list("classes", session.user.schoolId),
    new AccountModel(database).listBySchoolId(session.user.schoolId, "student"),
    database.collection("teacher_class_attendance").find({
      schoolId: session.user.schoolId,
    }).sort({ date: -1 }).limit(5000).toArray(),
  ]);
  const activeStudents = students.filter((student) => student.isActive);
  const attendanceByClass = new Map<string, typeof attendanceRecords>();
  const classById = new Map(classes.map((classGroup) => [classGroup.id, classGroup]));
  for (const attendance of attendanceRecords) {
    const classId = String(attendance.classId);
    attendanceByClass.set(classId, [
      ...(attendanceByClass.get(classId) ?? []),
      attendance,
    ]);
  }

  return {
    error: null,
    records: attendanceRecords.map((attendance) => {
      const classGroup = classById.get(String(attendance.classId));
      return {
        date: String(attendance.date),
        savedAt:
          attendance.savedAt instanceof Date
            ? attendance.savedAt.toISOString()
            : String(attendance.savedAt ?? ""),
        classId: String(attendance.classId),
        className: String(classGroup?.name ?? "Class"),
        section: String(classGroup?.section ?? ""),
        students: Array.isArray(attendance.records)
          ? attendance.records.map((record: Record<string, unknown>) => ({
              studentId: String(record.studentId),
              name: String(record.name ?? ""),
              rollNumber: String(record.rollNumber ?? ""),
              status: record.status === "present" ? "present" as const : "absent" as const,
            }))
          : [],
      };
    }),
    reports: classes.map((classGroup) => {
      const classAttendance = attendanceByClass.get(classGroup.id) ?? [];
      const statsByStudent = new Map<
        string,
        { name: string; rollNumber: string; presentDays: number; totalDays: number }
      >();
      for (const student of activeStudents.filter((item) => item.classId === classGroup.id)) {
        statsByStudent.set(student._id.toString(), {
          name: student.name,
          rollNumber: student.rollNumber ?? "",
          presentDays: 0,
          totalDays: 0,
        });
      }

      let presentCount = 0;
      let absentCount = 0;
      for (const attendance of classAttendance) {
        if (!Array.isArray(attendance.records)) continue;
        for (const record of attendance.records as Array<Record<string, unknown>>) {
          const studentId = String(record.studentId);
          const stats = statsByStudent.get(studentId) ?? {
            name: String(record.name ?? ""),
            rollNumber: String(record.rollNumber ?? ""),
            presentDays: 0,
            totalDays: 0,
          };
          stats.totalDays += 1;
          if (record.status === "present") {
            stats.presentDays += 1;
            presentCount += 1;
          } else {
            absentCount += 1;
          }
          statsByStudent.set(studentId, stats);
        }
      }

      return {
        id: String(classGroup.id),
        name: String(classGroup.name ?? ""),
        section: String(classGroup.section ?? ""),
        attendanceDays: classAttendance.length,
        presentCount,
        absentCount,
        students: [...statsByStudent.entries()]
          .map(([studentId, stats]) => ({
            studentId,
            ...stats,
            percentage: stats.totalDays
              ? Math.round((stats.presentDays / stats.totalDays) * 100)
              : null,
          }))
          .sort((left, right) => left.rollNumber.localeCompare(right.rollNumber)),
      };
    }),
  };
}
