"use server";

import { AccountModel } from "@backend/models/account.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import type { TeacherAssessment, TeacherMcq } from "@/lib/teacher-data";
import { z } from "zod";

type StudentProfile = {
  name: string;
  rollNumber: string;
  classId: string;
};

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().optional(),
  label: z.string().trim().min(1).max(300).optional(),
  capturedAt: z.string().datetime(),
}).nullable().optional();

function localStudentDataFallback() {
  return {
    error: null,
    source: "local" as const,
    student: null,
    assessments: [] as TeacherAssessment[],
    mcqs: [] as TeacherMcq[],
  };
}

export async function loadStudentAssessmentData() {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return {
      error: "Unauthorized.",
      source: "database" as const,
      student: null,
      assessments: [] as TeacherAssessment[],
      mcqs: [] as TeacherMcq[],
    };
  }

  if (
    !process.env.MONGODB_URI ||
    !process.env.MONGODB_DB_NAME ||
    !/^[a-f\d]{24}$/i.test(session.user.id)
  ) {
    return localStudentDataFallback();
  }

  const database = await getDatabase();
  const account = await new AccountModel(database).findById(session.user.id);
  if (
    !account ||
    account.role !== "student" ||
    account.schoolId !== session.user.schoolId ||
    !account.classId ||
    !account.rollNumber
  ) {
    return {
      error: "Your student profile or class assignment could not be found.",
      source: "database" as const,
      student: null,
      assessments: [] as TeacherAssessment[],
      mcqs: [] as TeacherMcq[],
    };
  }

  const storedAssessments = await database
    .collection("teacher_assessments")
    .find({
      schoolId: account.schoolId,
      classId: account.classId,
      active: true,
    })
    .sort({ createdAtDocument: -1 })
    .toArray();
  const assessmentIds = storedAssessments.map((assessment) => String(assessment.id));
  const storedMcqs = assessmentIds.length
    ? await database
        .collection("teacher_mcqs")
        .find({
          schoolId: account.schoolId,
          assessmentId: { $in: assessmentIds },
        })
        .sort({ createdAt: 1 })
        .toArray()
    : [];

  const student: StudentProfile = {
    name: account.name,
    rollNumber: account.rollNumber,
    classId: account.classId,
  };

  return {
    error: null,
    source: "database" as const,
    student,
    assessments: storedAssessments.map((assessment) => ({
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
      active: true,
      createdAt: String(assessment.createdAt),
    })),
    mcqs: storedMcqs.map((mcq) => ({
      id: String(mcq.id),
      assessmentId: String(mcq.assessmentId),
      question: String(mcq.question),
      options: Array.isArray(mcq.options) ? mcq.options.map(String) : [],
      correctOption:
        typeof mcq.correctOption === "number" ? mcq.correctOption : undefined,
    })),
  };
}

export async function startStudentAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({
    assessmentId: z.string().min(1),
    location: locationSchema,
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: null,
      startedAt: new Date().toISOString(),
      remainingSeconds: null,
      answers: {},
      questionIndex: 0,
    };
  }
  if (!/^[a-f\d]{24}$/i.test(session.user.id)) {
    return { error: "Your student account could not be verified." };
  }

  const database = await getDatabase();
  const account = await new AccountModel(database).findById(session.user.id);
  if (
    !account ||
    account.role !== "student" ||
    account.schoolId !== session.user.schoolId ||
    !account.classId
  ) {
    return { error: "Your student profile or class assignment could not be found." };
  }

  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: account.schoolId,
    classId: account.classId,
    active: true,
  });
  if (!assessment) {
    return { error: "This assessment is not active for your class." };
  }

  const attempts = database.collection("teacher_assessment_attempts");
  const existingAttempt = await attempts.findOne({
    schoolId: account.schoolId,
    assessmentId: parsed.data.assessmentId,
    studentId: session.user.id,
  });
  if (existingAttempt) {
    if (existingAttempt.status !== "in_progress") {
      return {
        error: existingAttempt.status === "interrupted"
          ? "Your teacher must restart this assessment before you can continue."
          : "This assessment has already ended.",
      };
    }

    const now = new Date();
    const startedAtDate = existingAttempt.startedAt instanceof Date
      ? existingAttempt.startedAt
      : new Date(String(existingAttempt.startedAt ?? now.toISOString()));
    const storedRemainingSeconds =
      typeof existingAttempt.remainingSeconds === "number"
        ? existingAttempt.remainingSeconds
        : (typeof assessment.durationMinutes === "number" ? assessment.durationMinutes : 45) * 60;
    const remainingSeconds = Math.max(
      0,
      storedRemainingSeconds - Math.floor((now.getTime() - startedAtDate.getTime()) / 1000),
    );
    if (remainingSeconds <= 0) {
      await attempts.updateOne(
        { _id: existingAttempt._id, studentId: session.user.id, status: "in_progress" },
        {
          $set: {
            status: "expired",
            endReason: "time-ended",
            remainingSeconds: 0,
            endedAt: now,
            updatedAt: now,
          },
        },
      );
      return { error: "There is no time remaining for this assessment." };
    }

    if (existingAttempt.teacherRestartedAt) {
      await attempts.updateOne(
        { _id: existingAttempt._id, studentId: session.user.id },
        { $set: { resumeAcknowledgedAt: now } },
      );
    }
    return {
      error: null,
      startedAt: startedAtDate.toISOString(),
      remainingSeconds,
      answers: existingAttempt.answers &&
          typeof existingAttempt.answers === "object" &&
          !Array.isArray(existingAttempt.answers)
        ? existingAttempt.answers as Record<string, number>
        : {},
      questionIndex:
        typeof existingAttempt.questionIndex === "number"
          ? existingAttempt.questionIndex
          : 0,
    };
  }

  const startedAt = new Date();
  const durationMinutes =
    typeof assessment.durationMinutes === "number" ? assessment.durationMinutes : 45;
  const loginLocation = account.latestLoginLocation;
  const attemptLocation = loginLocation
    ? {
        latitude: loginLocation.latitude,
        longitude: loginLocation.longitude,
        ...(loginLocation.label ? { label: loginLocation.label } : {}),
        capturedAt: loginLocation.capturedAt.toISOString(),
      }
    : parsed.data.location ?? null;
  await attempts.updateOne(
    {
      schoolId: account.schoolId,
      assessmentId: parsed.data.assessmentId,
      studentId: session.user.id,
    },
    {
      $set: {
        status: "in_progress",
        startedAt,
        updatedAt: startedAt,
        remainingSeconds: durationMinutes * 60,
        questionIndex: 0,
        answers: {},
        location: attemptLocation,
      },
      $setOnInsert: {
        schoolId: account.schoolId,
        assessmentId: parsed.data.assessmentId,
        studentId: session.user.id,
        studentRollNumber: account.rollNumber,
        createdAt: startedAt,
      },
    },
    { upsert: true },
  );
  return {
    error: null,
    startedAt: startedAt.toISOString(),
    remainingSeconds: durationMinutes * 60,
    answers: {},
    questionIndex: 0,
  };
}

export async function finishStudentAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({
    assessmentId: z.string().min(1),
    reason: z.enum(["completed", "time-ended", "keyboard", "mouse-left"]),
    remainingSeconds: z.number().int().min(0).max(10800),
    answers: z.record(z.string(), z.number().int().min(0).max(3)),
    questionIndex: z.number().int().min(0).max(1000),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: null };
  }

  const database = await getDatabase();
  const now = new Date();
  const attempts = database.collection("teacher_assessment_attempts");
  const filter = {
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    studentId: session.user.id,
    status: "in_progress",
  };
  const attempt = await attempts.findOne(filter);
  if (!attempt) {
    return { error: "Your in-progress assessment could not be found." };
  }
  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
  });
  const configuredSeconds =
    (typeof assessment?.durationMinutes === "number" ? assessment.durationMinutes : 45) * 60;
  const storedRemainingSeconds =
    typeof attempt.remainingSeconds === "number" ? attempt.remainingSeconds : configuredSeconds;
  const startedAt = attempt.startedAt instanceof Date
    ? attempt.startedAt
    : new Date(String(attempt.startedAt ?? now.toISOString()));
  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000));
  const remainingSeconds = Math.min(
    parsed.data.remainingSeconds,
    Math.max(0, storedRemainingSeconds - elapsedSeconds),
  );
  const status =
    parsed.data.reason === "completed"
      ? "completed"
      : remainingSeconds > 0
        ? "interrupted"
        : "expired";
  const result = await attempts.updateOne(
    filter,
    {
      $set: {
        status,
        endReason: parsed.data.reason,
        remainingSeconds,
        answers: parsed.data.answers,
        questionIndex: parsed.data.questionIndex,
        endedAt: now,
        updatedAt: now,
      },
    },
  );
  if (!result.matchedCount) {
    return { error: "Your in-progress assessment could not be found." };
  }
  return { error: null };
}

export async function loadStudentRestartRequest() {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized.", attempt: null };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: null, attempt: null };
  }

  const database = await getDatabase();
  const attempts = database.collection("teacher_assessment_attempts");
  const attempt = await attempts.findOne({
    schoolId: session.user.schoolId,
    studentId: session.user.id,
    status: "in_progress",
    teacherRestartedAt: { $exists: true },
    resumeAcknowledgedAt: { $exists: false },
  });
  if (!attempt) {
    return { error: null, attempt: null };
  }

  const now = new Date();
  const startedAt = attempt.startedAt instanceof Date
    ? attempt.startedAt
    : new Date(String(attempt.startedAt ?? now.toISOString()));
  const remainingSeconds = Math.max(
    0,
    (typeof attempt.remainingSeconds === "number" ? attempt.remainingSeconds : 0) -
      Math.floor((now.getTime() - startedAt.getTime()) / 1000),
  );
  await attempts.updateOne(
    { _id: attempt._id, studentId: session.user.id, resumeAcknowledgedAt: { $exists: false } },
    {
      $set: remainingSeconds > 0
        ? { resumeAcknowledgedAt: now }
        : {
            resumeAcknowledgedAt: now,
            status: "expired",
            endReason: "time-ended",
            remainingSeconds: 0,
            endedAt: now,
            updatedAt: now,
          },
    },
  );
  if (remainingSeconds <= 0) {
    return { error: null, attempt: null };
  }
  return {
    error: null,
    attempt: {
      assessmentId: String(attempt.assessmentId),
      remainingSeconds,
      answers: attempt.answers && typeof attempt.answers === "object" && !Array.isArray(attempt.answers)
        ? attempt.answers as Record<string, number>
        : {},
      questionIndex: typeof attempt.questionIndex === "number" ? attempt.questionIndex : 0,
    },
  };
}
