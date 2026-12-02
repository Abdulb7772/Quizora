"use server";

import { z } from "zod";
import { ObjectId } from "mongodb";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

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
    return { error: null };
  }

  const database = await getDatabase();
  await database.collection("teacher_assessments").updateOne(
    { id: parsed.data.id, schoolId: session.user.schoolId, teacherId: session.user.id },
    {
      $set: {
        ...parsed.data,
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
    return { error: null };
  }

  const database = await getDatabase();
  await database.collection("teacher_assessments").deleteOne({
    id: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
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
    return { error: null, assessments: [] };
  }

  const database = await getDatabase();
  const assessments = await database.collection("teacher_assessments").find(
    { schoolId: session.user.schoolId, teacherId: session.user.id },
  ).sort({ createdAtDocument: -1 }).toArray();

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
      createdAt: String(assessment.createdAt),
    })),
  };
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
  if (!assessment) {
    return { error: "Assessment not found.", attempts: [] };
  }

  const attempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["in_progress", "interrupted", "expired"] },
  }).sort({ startedAt: 1 }).toArray();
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

  return {
    error: null,
    attempts: attempts.flatMap((attempt) => {
      const student = studentsById.get(String(attempt.studentId));
      if (!student) return [];
      const location = attempt.location ?? student.latestLoginLocation;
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
  if (!assessment) {
    return { error: "You cannot restart this assessment." };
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
