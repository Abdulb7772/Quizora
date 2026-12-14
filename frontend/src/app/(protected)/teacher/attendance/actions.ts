"use server";

import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { getDatabase } from "@/lib/db/mongodb";
import { loadTeacherAssignment } from "@/lib/server/teacher-scope";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
});

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function getAttendanceScope(classId: string) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", session: null, database: null, students: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: "Attendance is unavailable without a database.",
      session: null,
      database: null,
      students: [],
    };
  }

  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assignment?.classAssignments.some((item) => item.classId === classId)) {
    return {
      error: "You can only manage attendance for a class assigned to you.",
      session: null,
      database: null,
      students: [],
    };
  }

  const students = (await new AccountModel(database).listBySchoolId(
    session.user.schoolId,
    "student",
  ))
    .filter((student) => student.isActive && student.classId === classId)
    .map((student) => ({
      studentId: student._id.toString(),
      name: student.name,
      rollNumber: student.rollNumber ?? "",
    }))
    .sort((left, right) => left.rollNumber.localeCompare(right.rollNumber));

  return { error: null, session, database, students };
}

export async function loadTeacherAttendance(input: unknown) {
  const parsed = z.object({
    classId: z.string().trim().min(1).max(100),
    date: dateSchema,
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Select a valid attendance date.", students: [], attendance: null };
  }

  const scope = await getAttendanceScope(parsed.data.classId);
  if (scope.error || !scope.database || !scope.session) {
    return { error: scope.error, students: [], attendance: null };
  }

  const attendance = await scope.database.collection("teacher_class_attendance").findOne({
    schoolId: scope.session.user.schoolId,
    classId: parsed.data.classId,
    date: parsed.data.date,
  });
  return {
    error: null,
    students: scope.students,
    attendance: attendance
      ? {
          savedAt:
            attendance.savedAt instanceof Date
              ? attendance.savedAt.toISOString()
              : String(attendance.savedAt ?? ""),
          records: Array.isArray(attendance.records)
            ? attendance.records.map((record: Record<string, unknown>) => ({
                studentId: String(record.studentId),
                name: String(record.name),
                rollNumber: String(record.rollNumber ?? ""),
              status:
                record.status === "present"
                  ? "present" as const
                  : record.status === "leave"
                    ? "leave" as const
                    : "absent" as const,
              }))
            : [],
          editUntil: new Date(
            (attendance.savedAt instanceof Date
              ? attendance.savedAt
              : new Date(String(attendance.savedAt ?? ""))).getTime() + 60 * 60 * 1000,
          ).toISOString(),
        }
      : null,
  };
}

export async function saveTeacherAttendance(input: unknown) {
  const parsed = z.object({
    classId: z.string().trim().min(1).max(100),
    date: dateSchema,
    records: z.array(z.object({
      studentId: z.string().regex(/^[a-f\d]{24}$/i),
      status: z.enum(["present", "absent", "leave"]),
    })).min(1).max(1000),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid attendance data." };
  }

  const scope = await getAttendanceScope(parsed.data.classId);
  if (scope.error || !scope.database || !scope.session) {
    return { error: scope.error };
  }

  const attendanceCollection = scope.database.collection("teacher_class_attendance");
  await attendanceCollection.createIndex(
    { schoolId: 1, classId: 1, date: 1 },
    { unique: true, name: "one_teacher_attendance_per_class_date" },
  );
  const existing = await attendanceCollection.findOne({
    schoolId: scope.session.user.schoolId,
    classId: parsed.data.classId,
    date: parsed.data.date,
  });
  let baseStudents = scope.students;
  if (existing) {
    const savedAt = existing.savedAt instanceof Date
      ? existing.savedAt
      : new Date(String(existing.savedAt ?? ""));
    const editUntil = new Date(savedAt.getTime() + 60 * 60 * 1000);
    if (
      existing.teacherId !== scope.session.user.id ||
      !Number.isFinite(savedAt.getTime()) ||
      Date.now() >= editUntil.getTime()
    ) {
      return { error: "The one-hour edit period has expired. This attendance is locked." };
    }
    if (!Array.isArray(existing.records)) {
      return { error: "The saved attendance record is invalid and cannot be edited." };
    }
    baseStudents = existing.records.map((record: Record<string, unknown>) => ({
      studentId: String(record.studentId),
      name: String(record.name),
      rollNumber: String(record.rollNumber ?? ""),
    }));
  }

  const submittedIds = parsed.data.records.map((record) => record.studentId);
  const allowedIds = baseStudents.map((student) => student.studentId);
  if (
    new Set(submittedIds).size !== submittedIds.length ||
    submittedIds.length !== allowedIds.length ||
    allowedIds.some((studentId) => !submittedIds.includes(studentId))
  ) {
    return { error: "Attendance must include every student in this roster exactly once." };
  }

  const statusByStudentId = new Map(
    parsed.data.records.map((record) => [record.studentId, record.status]),
  );
  const records = baseStudents.map((student) => ({
    ...student,
    status: statusByStudentId.get(student.studentId),
  }));
  if (existing) {
    const savedAt = existing.savedAt instanceof Date
      ? existing.savedAt
      : new Date(String(existing.savedAt ?? ""));
    const editUntil = new Date(savedAt.getTime() + 60 * 60 * 1000);

    const updated = await attendanceCollection.updateOne(
      {
        _id: existing._id,
        teacherId: scope.session.user.id,
        savedAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
      { $set: { records, updatedAt: new Date() } },
    );
    if (!updated.matchedCount) {
      return { error: "The one-hour edit period has expired. This attendance is locked." };
    }
    return {
      error: null,
      savedAt: savedAt.toISOString(),
      editUntil: editUntil.toISOString(),
    };
  }

  const savedAt = new Date();
  try {
    await attendanceCollection.insertOne({
      schoolId: scope.session.user.schoolId,
      teacherId: scope.session.user.id,
      classId: parsed.data.classId,
      date: parsed.data.date,
      records,
      savedAt,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { error: "Attendance was saved in another session. Reload it to view or edit." };
    }
    throw error;
  }

  return {
    error: null,
    savedAt: savedAt.toISOString(),
    editUntil: new Date(savedAt.getTime() + 60 * 60 * 1000).toISOString(),
  };
}

export async function loadTeacherAttendanceHistory() {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", records: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Attendance history is unavailable without a database.", records: [] };
  }
  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assignment) {
    return { error: "Your class assignment could not be found.", records: [] };
  }
  const records = await database.collection("teacher_class_attendance").find({
    schoolId: session.user.schoolId,
    classId: { $in: assignment.classAssignments.map((item) => item.classId) },
  }).sort({ date: -1 }).limit(730).toArray();
  return {
    error: null,
    records: records.map((record) => ({
      classId: String(record.classId),
      date: String(record.date),
      savedAt:
        record.savedAt instanceof Date
          ? record.savedAt.toISOString()
          : String(record.savedAt ?? ""),
      records: Array.isArray(record.records)
        ? record.records.map((student: Record<string, unknown>) => ({
            studentId: String(student.studentId),
            name: String(student.name),
            rollNumber: String(student.rollNumber ?? ""),
        status:
          student.status === "present"
            ? "present" as const
            : student.status === "leave"
              ? "leave" as const
              : "absent" as const,
          }))
        : [],
    })),
  };
}
