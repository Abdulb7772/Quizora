"use server";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { getDatabase } from "@/lib/db/mongodb";

export async function loadSchoolAdminDashboardData() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", classes: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "School dashboard data is unavailable without a database.", classes: [] };
  }

  const database = await getDatabase();
  const [storedClasses, teachers, students, assessments, attempts] = await Promise.all([
    new SchoolAdminModel(database).list("classes", session.user.schoolId),
    new AccountModel(database).listBySchoolId(session.user.schoolId, "teacher"),
    new AccountModel(database).listBySchoolId(session.user.schoolId, "student"),
    database.collection("teacher_assessments").find({
      schoolId: session.user.schoolId,
    }, {
      projection: { id: 1, classId: 1, subject: 1 },
    }).toArray(),
    database.collection("teacher_assessment_attempts").find({
      schoolId: session.user.schoolId,
      status: { $in: ["completed", "interrupted", "expired", "closed"] },
    }, {
      projection: { assessmentId: 1, score: 1, totalQuestions: 1, percentage: 1 },
    }).toArray(),
  ]);
  const assessmentById = new Map(
    assessments.map((assessment) => [String(assessment.id), assessment]),
  );
  const scoreEntries = new Map<string, number[]>();
  for (const attempt of attempts) {
    const assessment = assessmentById.get(String(attempt.assessmentId));
    if (!assessment) continue;
    const percentage =
      typeof attempt.percentage === "number"
        ? attempt.percentage
        : typeof attempt.score === "number" &&
            typeof attempt.totalQuestions === "number" &&
            attempt.totalQuestions > 0
          ? Math.round((attempt.score / attempt.totalQuestions) * 100)
          : null;
    if (percentage === null) continue;
    const key = `${String(assessment.classId)}:${String(assessment.subject)}`;
    scoreEntries.set(key, [...(scoreEntries.get(key) ?? []), percentage]);
  }

  return {
    error: null,
    classes: storedClasses.map((classGroup) => {
      const id = String(classGroup.id);
      const subjects = Array.isArray(classGroup.subjects)
        ? classGroup.subjects.map(String)
        : [];
      return {
        id,
        name: String(classGroup.name ?? ""),
        section: String(classGroup.section ?? ""),
        studentCount: students.filter(
          (student) => student.isActive && student.classId === id,
        ).length,
        teachers: teachers
          .filter((teacher) => teacher.classId === id)
          .map((teacher) => ({
            id: teacher._id.toString(),
            name: teacher.name,
            subjects: teacher.subjects ?? [],
          })),
        subjectScores: subjects.map((subject) => {
          const scores = scoreEntries.get(`${id}:${subject}`) ?? [];
          return {
            name: subject,
            score: scores.length
              ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
              : null,
          };
        }),
      };
    }),
  };
}
