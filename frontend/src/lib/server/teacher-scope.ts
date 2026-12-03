import type { Db } from "mongodb";

import { AccountModel } from "@backend/models/account.model";

export type TeacherAssignment = {
  classId: string;
  subjects: string[];
};

export async function loadTeacherAssignment(
  database: Db,
  teacherId: string,
  schoolId: string,
): Promise<TeacherAssignment | null> {
  const account = await new AccountModel(database).findById(teacherId);
  if (
    !account ||
    account.role !== "teacher" ||
    account.schoolId !== schoolId ||
    !account.classId ||
    !account.subjects?.length
  ) {
    return null;
  }
  return { classId: account.classId, subjects: account.subjects };
}

export function teacherCanAccessAssessment(
  assignment: TeacherAssignment | null,
  assessment: Record<string, unknown> | null,
) {
  if (!assignment || !assessment) {
    return false;
  }
  const { subject } = assessment;
  return (
    assessment.classId === assignment.classId &&
    typeof subject === "string" &&
    assignment.subjects.some(
      (assigned) => assigned.toLowerCase() === subject.toLowerCase(),
    )
  );
}
