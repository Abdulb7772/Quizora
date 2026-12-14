"use server";

import { ObjectId } from "mongodb";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { calculateAssessmentScore } from "@/lib/assessment-scoring";
import { SchoolAdminModel } from "@backend/models/school-admin.model";

export async function loadSchoolAdminAssessmentData() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", classes: [], assessments: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments are unavailable without a database.", classes: [], assessments: [] };
  }

  const database = await getDatabase();
  const [classes, assessments] = await Promise.all([
    new SchoolAdminModel(database).list("classes", session.user.schoolId),
    database.collection("teacher_assessments").find({
      schoolId: session.user.schoolId,
    }).sort({ createdAtDocument: -1 }).limit(200).toArray(),
  ]);
  const assessmentIds = assessments.map((assessment) => String(assessment.id));
  const [questions, attempts] = assessmentIds.length
    ? await Promise.all([
        database.collection("teacher_mcqs").find({
          schoolId: session.user.schoolId,
          assessmentId: { $in: assessmentIds },
        }).sort({ createdAt: 1 }).toArray(),
        database.collection("teacher_assessment_attempts").find({
          schoolId: session.user.schoolId,
          assessmentId: { $in: assessmentIds },
          status: { $ne: "in_progress" },
        }).sort({ startedAt: 1 }).toArray(),
      ])
    : [[], []];
  const studentIds = [
    ...new Set(
      attempts
        .map((attempt) => String(attempt.studentId))
        .filter((id) => ObjectId.isValid(id)),
    ),
  ].map((id) => new ObjectId(id));
  const students = studentIds.length
    ? await database.collection("users").find({
        _id: { $in: studentIds },
        schoolId: session.user.schoolId,
        role: "student",
      }, {
        projection: { name: 1, rollNumber: 1 },
      }).toArray()
    : [];
  const studentById = new Map(
    students.map((student) => [student._id.toString(), student]),
  );
  const questionsByAssessment = new Map<string, typeof questions>();
  for (const question of questions) {
    const assessmentId = String(question.assessmentId);
    questionsByAssessment.set(assessmentId, [
      ...(questionsByAssessment.get(assessmentId) ?? []),
      question,
    ]);
  }
  const attemptsByAssessment = new Map<string, typeof attempts>();
  for (const attempt of attempts) {
    const assessmentId = String(attempt.assessmentId);
    attemptsByAssessment.set(assessmentId, [
      ...(attemptsByAssessment.get(assessmentId) ?? []),
      attempt,
    ]);
  }
  const occurrenceByStudentAndAssessment = new Map<string, number>();

  return {
    error: null,
    classes: classes.map((classGroup) => ({
      id: String(classGroup.id),
      name: String(classGroup.name ?? ""),
      section: String(classGroup.section ?? ""),
      subjects: Array.isArray(classGroup.subjects)
        ? classGroup.subjects.map(String)
        : [],
    })),
    assessments: assessments.map((assessment) => {
      const id = String(assessment.id);
      const assessmentQuestions = questionsByAssessment.get(id) ?? [];
      const scoreAttempts = (attemptsByAssessment.get(id) ?? []).flatMap((attempt) => {
        const student = studentById.get(String(attempt.studentId));
        if (!student) return [];
        const pairKey = `${id}:${attempt.studentId}`;
        const attemptNumber =
          typeof attempt.attemptNumber === "number"
            ? attempt.attemptNumber
            : (occurrenceByStudentAndAssessment.get(pairKey) ?? 0) + 1;
        occurrenceByStudentAndAssessment.set(pairKey, attemptNumber);
        const answers =
          attempt.answers && typeof attempt.answers === "object"
            ? attempt.answers as Record<string, unknown>
            : {};
        const calculated = calculateAssessmentScore(
          assessmentQuestions,
          answers,
          typeof assessment.marksPerQuestion === "number"
            ? assessment.marksPerQuestion
            : 1,
          typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
          typeof assessment.subjectiveMaximumMarks === "number"
            ? assessment.subjectiveMaximumMarks
            : 0,
        );
        const score = calculated.score;
        const total = calculated.totalMarks;
        const submittedDate = attempt.endedAt ?? attempt.updatedAt ?? attempt.startedAt;
        const submittedAt =
          submittedDate instanceof Date
            ? submittedDate.toISOString()
            : String(submittedDate ?? "");
        return [{
          id: String(attempt._id),
          studentName: String(student.name),
          rollNumber: String(student.rollNumber ?? attempt.studentRollNumber ?? ""),
          attemptNumber,
          status: String(attempt.status),
          score,
          total,
          totalMarks: calculated.totalMarks,
          percentage: calculated.percentage,
          submittedAt,
        }];
      });

      return {
        id,
        title: String(assessment.title ?? "Untitled assessment"),
        classId: String(assessment.classId ?? ""),
        subject: String(assessment.subject ?? ""),
        kind: assessment.kind === "paper" ? "paper" as const : "test" as const,
        durationMinutes:
          typeof assessment.durationMinutes === "number"
            ? assessment.durationMinutes
            : 45,
        marksPerQuestion:
          typeof assessment.marksPerQuestion === "number"
            ? assessment.marksPerQuestion
            : 1,
        subjectiveMaximumMarks:
          typeof assessment.subjectiveMaximumMarks === "number"
            ? assessment.subjectiveMaximumMarks
            : 0,
        active: Boolean(assessment.active),
        createdAt: String(assessment.createdAt ?? ""),
        questions: assessmentQuestions.map((question) => ({
          id: String(question.id),
          question: String(question.question ?? ""),
          options: Array.isArray(question.options)
            ? question.options.map(String)
            : [],
          ...(typeof question.scenarioText === "string"
            ? { scenarioText: question.scenarioText }
            : {}),
          ...(typeof question.scenarioImageUrl === "string"
            ? { scenarioImageUrl: question.scenarioImageUrl }
            : {}),
          correctOption:
            typeof question.correctOption === "number"
              ? question.correctOption
              : null,
        })),
        attempts: scoreAttempts,
      };
    }),
  };
}
