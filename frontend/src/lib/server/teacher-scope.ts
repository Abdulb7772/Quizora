import type { Db } from "mongodb";

import { AccountModel } from "@backend/models/account.model";
import type { TeacherClassAssignment } from "@backend/models/user.model";

export type TeacherAssignment = {
  classAssignments: TeacherClassAssignment[];
  classId: string;
  subjects: string[];
};

export async function loadTeacherAssignment(
  database: Db,
  teacherId: string,
  schoolId: string,
): Promise<TeacherAssignment | null> {
  const account = await new AccountModel(database).findById(teacherId);
  if (!account || account.role !== "teacher" || account.schoolId !== schoolId) {
    return null;
  }
  const classAssignments = Array.isArray(account.classAssignments)
    ? account.classAssignments.filter(
        (assignment) =>
          typeof assignment.classId === "string" &&
          assignment.classId.length > 0 &&
          Array.isArray(assignment.subjects) &&
          assignment.subjects.length > 0,
      )
    : [];
  const assignments = classAssignments.length
    ? classAssignments
    : account.classId && account.subjects?.length
      ? [{
          classId: account.classId,
          subjects: account.subjects,
          isClassTeacher: account.isClassTeacher ?? false,
        }]
      : [];
  const primaryAssignment = assignments[0];
  if (!primaryAssignment) return null;
  return {
    classAssignments: assignments,
    classId: primaryAssignment.classId,
    subjects: primaryAssignment.subjects,
  };
}

export function teacherCanAccessAssessment(
  assignment: TeacherAssignment | null,
  assessment: Record<string, unknown> | null,
) {
  if (!assignment || !assessment) {
    return false;
  }
  const { subject } = assessment;
  return typeof subject === "string" && assignment.classAssignments.some(
    (assigned) =>
      assessment.classId === assigned.classId &&
      assigned.subjects.some(
        (assignedSubject) =>
          assignedSubject.toLowerCase() === subject.toLowerCase(),
      ),
  );
}

export function teacherCanViewAssessmentScores(
  assignment: TeacherAssignment | null,
  assessment: Record<string, unknown> | null,
) {
  if (!assignment || !assessment || typeof assessment.classId !== "string") {
    return false;
  }
  return (
    teacherCanAccessAssessment(assignment, assessment) ||
    assignment.classAssignments.some(
      (classAssignment) =>
        classAssignment.classId === assessment.classId &&
        classAssignment.isClassTeacher,
    )
  );
}
