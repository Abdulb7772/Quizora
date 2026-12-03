"use server";

import { z } from "zod";
import { ObjectId } from "mongodb";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import {
  loadTeacherAssignment,
  teacherCanAccessAssessment,
} from "@/lib/server/teacher-scope";
import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";

const assessmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  classId: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  kind: z.enum(["test", "paper"]),
  showAnswers: z.boolean(),
  durationMinutes: z.number().int().min(1).max(180),
  active: z.boolean().optional(),
  createdAt: z.string(),
});

function calculateAssessmentScore(
  questions: Array<{ id?: unknown; correctOption?: unknown }>,
  answers: unknown,
) {
  const answerMap =
    answers && typeof answers === "object" && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)
      : {};
  const score = questions.reduce(
    (total, question) =>
      total +
      (typeof question.correctOption === "number" &&
      answerMap[String(question.id)] === question.correctOption
        ? 1
        : 0),
    0,
  );
  return {
    score,
    totalQuestions: questions.length,
    percentage: questions.length
      ? Math.round((score / questions.length) * 100)
      : 0,
  };
}

export async function loadTeacherAssignmentContext() {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", teacher: null, classes: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Teacher assignments are unavailable without a database.", teacher: null, classes: [] };
  }
  const database = await getDatabase();
  const [account, assignment, storedClasses] = await Promise.all([
    new AccountModel(database).findById(session.user.id),
    loadTeacherAssignment(database, session.user.id, session.user.schoolId),
    new SchoolAdminModel(database).list("classes", session.user.schoolId),
  ]);
  if (!account || account.role !== "teacher" || !assignment) {
    return { error: "Your class and subject assignment could not be found.", teacher: null, classes: [] };
  }
  const classGroup = storedClasses.find((item) => item.id === assignment.classId);
  if (!classGroup) {
    return { error: "Your assigned class could not be found in your school.", teacher: null, classes: [] };
  }
  return {
    error: null,
    teacher: {
      id: account._id.toString(),
      accountId: account._id.toString(),
      name: account.name,
      email: account.email,
      classId: assignment.classId,
      subjects: assignment.subjects,
    },
    classes: [{
      id: assignment.classId,
      name: String(classGroup.name ?? ""),
      section: String(classGroup.section ?? ""),
      subjects: Array.isArray(classGroup.subjects)
        ? classGroup.subjects.map(String)
        : [],
    }],
  };
}

export async function saveTeacherAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = assessmentSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid assessment." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments cannot be saved without a database." };
  }

  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (
    !assignment ||
    parsed.data.classId !== assignment.classId ||
    !assignment.subjects.some(
      (subject) => subject.toLowerCase() === parsed.data.subject.toLowerCase(),
    )
  ) {
    return { error: "This class or subject is not assigned to your account." };
  }
  const collection = database.collection("teacher_assessments");
  await collection.createIndex(
    { schoolId: 1, id: 1 },
    { unique: true, name: "unique_assessment_per_school" },
  );
  const existingAssessment = await collection.findOne({
    schoolId: session.user.schoolId,
    id: parsed.data.id,
  });
  if (
    existingAssessment &&
    (existingAssessment.teacherId !== session.user.id ||
      !teacherCanAccessAssessment(assignment, existingAssessment))
  ) {
    return { error: "This assessment cannot be updated from your current assignment." };
  }
  const canonicalSubject = assignment.subjects.find(
    (subject) => subject.toLowerCase() === parsed.data.subject.toLowerCase(),
  );
  await database.collection("teacher_assessments").updateOne(
    { id: parsed.data.id, schoolId: session.user.schoolId, teacherId: session.user.id },
    {
      $set: {
        ...parsed.data,
        subject: canonicalSubject,
        schoolId: session.user.schoolId,
        teacherId: session.user.id,
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAtDocument: new Date() },
    },
    { upsert: true },
  );
  return { error: null };
}

export async function deleteTeacherAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments cannot be deleted without a database." };
  }

  const database = await getDatabase();
  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes." };
  }
  await database.collection("teacher_assessments").deleteOne({
    id: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
    classId: assignment?.classId,
    subject: { $in: assignment?.subjects },
  });
  await database.collection("teacher_mcqs").deleteMany({
    assessmentId: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  return { error: null };
}

export async function loadTeacherAssessments() {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", assessments: [] };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments are unavailable without a database.", assessments: [] };
  }

  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assignment) {
    return { error: "Your class and subject assignment could not be found.", assessments: [] };
  }
  const assessments = await database.collection("teacher_assessments").find(
    {
      schoolId: session.user.schoolId,
      teacherId: session.user.id,
      classId: assignment.classId,
      subject: { $in: assignment.subjects },
    },
  ).sort({ createdAtDocument: -1 }).toArray();
  const assessmentIds = assessments.map((assessment) => String(assessment.id));
  const attemptCounts = assessmentIds.length
    ? await database.collection("teacher_assessment_attempts").aggregate<{
        _id: string;
        count: number;
      }>([
        {
          $match: {
            schoolId: session.user.schoolId,
            assessmentId: { $in: assessmentIds },
          },
        },
        { $group: { _id: "$assessmentId", count: { $sum: 1 } } },
      ]).toArray()
    : [];
  const attemptsByAssessment = new Map(
    attemptCounts.map((entry) => [String(entry._id), entry.count]),
  );

  return {
    error: null,
    assessments: assessments.map((assessment) => ({
      id: String(assessment.id),
      title: String(assessment.title),
      classId: String(assessment.classId),
      subject: String(assessment.subject),
      kind: assessment.kind === "paper" ? "paper" as const : "test" as const,
      showAnswers: Boolean(assessment.showAnswers),
      durationMinutes:
        typeof assessment.durationMinutes === "number"
          ? assessment.durationMinutes
          : 45,
      active: Boolean(assessment.active),
      attemptCount: attemptsByAssessment.get(String(assessment.id)) ?? 0,
      createdAt: String(assessment.createdAt),
    })),
  };
}

export async function activateTeacherAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({ assessmentId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments cannot be activated without a database." };
  }

  const database = await getDatabase();
  const filter = {
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  };
  const assessment = await database.collection("teacher_assessments").findOne(filter);
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes." };
  }

  await database.collection("teacher_assessments").updateMany(
    {
      schoolId: session.user.schoolId,
      teacherId: session.user.id,
      classId: assignment?.classId,
      subject: { $in: assignment?.subjects },
    },
    { $set: { active: false } },
  );
  await database.collection("teacher_assessments").updateOne(
    filter,
    { $set: { active: true, activatedAt: new Date(), updatedAt: new Date() } },
  );
  return { error: null };
}

export async function endTeacherAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({ assessmentId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Assessments cannot be ended without a database." };
  }

  const database = await getDatabase();
  const assessmentFilter = {
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  };
  const assessment = await database.collection("teacher_assessments").findOne(assessmentFilter);
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes." };
  }

  const now = new Date();
  await database.collection("teacher_assessments").updateOne(
    assessmentFilter,
    { $set: { active: false, endedAt: now, updatedAt: now } },
  );

  const attempts = database.collection("teacher_assessment_attempts");
  const questions = await database.collection<{
    id: string;
    correctOption?: number;
  }>("teacher_mcqs").find(
    {
      schoolId: session.user.schoolId,
      assessmentId: parsed.data.assessmentId,
    },
    { projection: { id: 1, correctOption: 1 } },
  ).toArray();
  const activeAttempts = await attempts.find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: "in_progress",
  }).toArray();
  for (const attempt of activeAttempts) {
    const result = calculateAssessmentScore(questions, attempt.answers);
    await attempts.updateOne(
      { _id: attempt._id, status: "in_progress" },
      {
        $set: {
          ...result,
          status: "closed",
          endReason: "teacher-ended",
          endedAt: now,
          updatedAt: now,
        },
      },
    );
  }
  return { error: null };
}

export async function loadTeacherLiveAttempts(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", attempts: [] };
  }

  const parsed = z.object({ assessmentId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment.", attempts: [] };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: null, attempts: [] };
  }

  const database = await getDatabase();
  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes.", attempts: [] };
  }

  const attempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["in_progress", "interrupted", "expired", "completed", "closed"] },
  }).sort({ startedAt: -1 }).toArray();
  const attemptCountsByStudent = new Map<string, number>();
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    attemptCountsByStudent.set(
      studentId,
      (attemptCountsByStudent.get(studentId) ?? 0) + 1,
    );
  }
  const studentIds = attempts
    .map((attempt) => String(attempt.studentId))
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const students = studentIds.length
    ? await database.collection("users").find(
        { _id: { $in: studentIds }, schoolId: session.user.schoolId, role: "student" },
      { projection: { name: 1, rollNumber: 1, latestLoginLocation: 1 } },
      ).toArray()
    : [];
  const studentsById = new Map(students.map((student) => [student._id.toString(), student]));
  const questions = await database.collection<{
    id: string;
    correctOption?: number;
  }>("teacher_mcqs").find(
    {
      schoolId: session.user.schoolId,
      assessmentId: parsed.data.assessmentId,
    },
    { projection: { id: 1, correctOption: 1 } },
  ).toArray();

  return {
    error: null,
    attempts: attempts.flatMap((attempt) => {
      const student = studentsById.get(String(attempt.studentId));
      if (!student) return [];
      const location = attempt.location ?? student.latestLoginLocation;
      const calculated = calculateAssessmentScore(questions, attempt.answers);
      const isFinished = attempt.status !== "in_progress";
      return [{
        id: String(attempt._id),
        studentId: String(attempt.studentId),
        name: String(student.name),
        rollNumber: String(student.rollNumber ?? attempt.studentRollNumber ?? ""),
        startedAt: attempt.startedAt instanceof Date
          ? attempt.startedAt.toISOString()
          : String(attempt.startedAt ?? ""),
        status: String(attempt.status),
        endReason: typeof attempt.endReason === "string" ? attempt.endReason : null,
        attemptNumber:
          typeof attempt.attemptNumber === "number" ? attempt.attemptNumber : 1,
        attemptCount: attemptCountsByStudent.get(String(attempt.studentId)) ?? 1,
        score:
          typeof attempt.score === "number"
            ? attempt.score
            : isFinished
              ? calculated.score
              : null,
        totalQuestions:
          typeof attempt.totalQuestions === "number"
            ? attempt.totalQuestions
            : isFinished
              ? calculated.totalQuestions
              : null,
        percentage:
          typeof attempt.percentage === "number"
            ? attempt.percentage
            : isFinished
              ? calculated.percentage
              : null,
        remainingSeconds:
          typeof attempt.remainingSeconds === "number" ? attempt.remainingSeconds : null,
        location:
          location &&
          typeof location.latitude === "number" &&
          typeof location.longitude === "number"
            ? {
                latitude: location.latitude,
                longitude: location.longitude,
                label:
                  typeof location.label === "string"
                    ? location.label
                    : typeof student.latestLoginLocation?.label === "string"
                      ? student.latestLoginLocation.label
                      : null,
                accuracy:
                  typeof location.accuracy === "number"
                    ? location.accuracy
                    : null,
                capturedAt: String(location.capturedAt ?? ""),
              }
            : null,
      }];
    }),
  };
}

export async function loadTeacherScoreReport(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", assessment: null, attempts: [] };
  }
  const parsed = z.object({
    assessmentId: z.string().min(1),
    fromDate: z.string().datetime().optional(),
    toDateExclusive: z.string().datetime().optional(),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid score report filters.", assessment: null, attempts: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Score reports are unavailable without a database.", assessment: null, attempts: [] };
  }

  const database = await getDatabase();
  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assessment || !teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes.", assessment: null, attempts: [] };
  }

  const attempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["completed", "interrupted", "expired", "closed"] },
  }).sort({ startedAt: 1 }).toArray();
  const studentIds = attempts
    .map((attempt) => String(attempt.studentId))
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const students = studentIds.length
    ? await database.collection("users").find(
        { _id: { $in: studentIds }, schoolId: session.user.schoolId, role: "student" },
        { projection: { name: 1, rollNumber: 1 } },
      ).toArray()
    : [];
  const studentsById = new Map(students.map((student) => [student._id.toString(), student]));
  const questions = await database.collection<{
    id: string;
    correctOption?: number;
  }>("teacher_mcqs").find(
    {
      schoolId: session.user.schoolId,
      assessmentId: parsed.data.assessmentId,
    },
    { projection: { id: 1, correctOption: 1 } },
  ).toArray();
  const totalAttemptsByStudent = new Map<string, number>();
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    totalAttemptsByStudent.set(
      studentId,
      (totalAttemptsByStudent.get(studentId) ?? 0) + 1,
    );
  }
  const occurrenceByStudent = new Map<string, number>();
  const from = parsed.data.fromDate ? new Date(parsed.data.fromDate) : null;
  const until = parsed.data.toDateExclusive
    ? new Date(parsed.data.toDateExclusive)
    : null;
  if (
    (from && Number.isNaN(from.getTime())) ||
    (until && Number.isNaN(until.getTime())) ||
    (from && until && from > until)
  ) {
    return { error: "Choose a valid date range.", assessment: null, attempts: [] };
  }
  const reportRows = [];
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    const attemptNumber =
      typeof attempt.attemptNumber === "number"
        ? attempt.attemptNumber
        : (occurrenceByStudent.get(studentId) ?? 0) + 1;
    occurrenceByStudent.set(studentId, attemptNumber);
    const dateValue = attempt.endedAt ?? attempt.updatedAt ?? attempt.startedAt;
    const endedAt = dateValue instanceof Date ? dateValue : new Date(String(dateValue));
    if (
      Number.isNaN(endedAt.getTime()) ||
      (from && endedAt < from) ||
      (until && endedAt >= until)
    ) {
      continue;
    }

    const student = studentsById.get(studentId);
    if (!student) continue;
    const calculated = calculateAssessmentScore(questions, attempt.answers);
    reportRows.push({
      id: String(attempt._id),
      studentId,
      name: String(student.name),
      rollNumber: String(student.rollNumber ?? attempt.studentRollNumber ?? ""),
      attemptNumber,
      attemptCount: totalAttemptsByStudent.get(studentId) ?? 1,
      status: String(attempt.status),
      score: typeof attempt.score === "number" ? attempt.score : calculated.score,
      totalQuestions:
        typeof attempt.totalQuestions === "number"
          ? attempt.totalQuestions
          : calculated.totalQuestions,
      percentage:
        typeof attempt.percentage === "number"
          ? attempt.percentage
          : calculated.percentage,
      submittedAt: endedAt.toISOString(),
    });
  }

  return {
    error: null,
    assessment: {
      id: String(assessment.id),
      title: String(assessment.title),
      subject: String(assessment.subject),
      kind: assessment.kind === "paper" ? "paper" as const : "test" as const,
    },
    attempts: reportRows.reverse(),
  };
}

export async function restartTeacherAssessmentAttempt(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({ attemptId: z.string().min(1) }).safeParse(input);
  if (!parsed.success || !ObjectId.isValid(parsed.data.attemptId)) {
    return { error: "Invalid student attempt." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student attempts are unavailable without a database." };
  }

  const database = await getDatabase();
  const attempt = await database.collection("teacher_assessment_attempts").findOne({
    _id: new ObjectId(parsed.data.attemptId),
    schoolId: session.user.schoolId,
    status: "interrupted",
    remainingSeconds: { $gt: 0 },
  });
  if (!attempt) {
    return { error: "This student has no remaining time to restart." };
  }

  const assessment = await database.collection("teacher_assessments").findOne({
    id: attempt.assessmentId,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "You cannot restart an assessment outside your assignment." };
  }

  const now = new Date();
  const result = await database.collection("teacher_assessment_attempts").updateOne(
    {
      _id: attempt._id,
      schoolId: session.user.schoolId,
      status: "interrupted",
      remainingSeconds: { $gt: 0 },
    },
    {
      $set: {
        status: "in_progress",
        startedAt: now,
        updatedAt: now,
        teacherRestartedAt: now,
      },
      $unset: { resumeAcknowledgedAt: "" },
    },
  );
  if (!result.matchedCount) {
    return { error: "This student attempt has already changed. Refresh and try again." };
  }
  return { error: null };
}
