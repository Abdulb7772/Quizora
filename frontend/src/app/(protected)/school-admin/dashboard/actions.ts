"use server";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { getDatabase } from "@/lib/db/mongodb";
import { calculateAssessmentScore } from "@/lib/assessment-scoring";

export async function loadSchoolAdminDashboardData() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", classes: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "School dashboard data is unavailable without a database.", classes: [] };
  }

  const database = await getDatabase();
  const [storedClasses, teachers, students, assessments, attempts, questions] = await Promise.all([
    new SchoolAdminModel(database).list("classes", session.user.schoolId),
    new AccountModel(database).listBySchoolId(session.user.schoolId, "teacher"),
    new AccountModel(database).listBySchoolId(session.user.schoolId, "student"),
    database.collection("teacher_assessments").find({
      schoolId: session.user.schoolId,
    }, {
      projection: {
        id: 1,
        classId: 1,
        subject: 1,
        marksPerQuestion: 1,
        subjectiveMaximumMarks: 1,
      },
    }).toArray(),
    database.collection("teacher_assessment_attempts").find({
      schoolId: session.user.schoolId,
      status: { $in: ["completed", "interrupted", "expired", "closed"] },
    }, {
      projection: { assessmentId: 1, answers: 1, subjectiveMarks: 1 },
    }).toArray(),
    database.collection<{
      id: string;
      assessmentId: string;
      correctOption?: number;
    }>("teacher_mcqs").find({
      schoolId: session.user.schoolId,
    }, {
      projection: { id: 1, assessmentId: 1, correctOption: 1 },
    }).toArray(),
  ]);
  const assessmentById = new Map(
    assessments.map((assessment) => [String(assessment.id), assessment]),
  );
  const scoreEntries = new Map<string, number[]>();
  const questionsByAssessment = new Map<string, typeof questions>();
  for (const question of questions) {
    const assessmentId = String(question.assessmentId);
    questionsByAssessment.set(assessmentId, [
      ...(questionsByAssessment.get(assessmentId) ?? []),
      question,
    ]);
  }
  for (const attempt of attempts) {
    const assessmentId = String(attempt.assessmentId);
    const assessment = assessmentById.get(assessmentId);
    if (!assessment) continue;
    const calculated = calculateAssessmentScore(
      questionsByAssessment.get(assessmentId) ?? [],
      attempt.answers,
      typeof assessment.marksPerQuestion === "number"
        ? assessment.marksPerQuestion
        : 1,
      typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
      typeof assessment.subjectiveMaximumMarks === "number"
        ? assessment.subjectiveMaximumMarks
        : 0,
    );
    if (!calculated.totalQuestions) continue;
    const key = `${String(assessment.classId)}:${String(assessment.subject)}`;
    scoreEntries.set(key, [
      ...(scoreEntries.get(key) ?? []),
      calculated.percentage,
    ]);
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
        teachers: teachers.flatMap((teacher) => {
          const assignment = teacher.classAssignments?.find(
            (item) => item.classId === id,
          ) ?? (teacher.classId === id
            ? {
                classId: id,
                subjects: teacher.subjects ?? [],
                isClassTeacher: teacher.isClassTeacher ?? false,
              }
            : null);
          return assignment
            ? [{
                id: teacher._id.toString(),
                name: teacher.name,
                subjects: assignment.subjects,
                isClassTeacher: assignment.isClassTeacher,
              }]
            : [];
        }),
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
