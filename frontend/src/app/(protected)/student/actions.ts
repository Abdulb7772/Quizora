"use server";

import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";

import { AccountModel } from "@backend/models/account.model";
import { resolveLocationLabel } from "@backend/services/auth.service";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import type {
  StudentAttempt,
  TeacherAssessment,
  TeacherMcq,
} from "@/lib/teacher-data";
import { calculateAssessmentScore } from "@/lib/assessment-scoring";
import { z } from "zod";

type StudentProfile = {
  name: string;
  rollNumber: string;
  classId: string;
};

type AssessmentQuestion = {
  id: string;
  options: string[];
};

function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function createQuestionVariant(questions: AssessmentQuestion[]) {
  return {
    questionOrder: shuffled(questions.map((question) => String(question.id))),
    optionOrders: Object.fromEntries(
      questions.map((question) => [
        String(question.id),
        shuffled(question.options.map((_, index) => index)),
      ]),
    ) as Record<string, number[]>,
  };
}

function readQuestionVariant(
  attempt: Record<string, unknown>,
  questions: AssessmentQuestion[],
) {
  const questionIds = questions.map((question) => String(question.id));
  const storedQuestionOrder = attempt.questionOrder;
  const questionOrder =
    Array.isArray(storedQuestionOrder) &&
    storedQuestionOrder.length === questionIds.length &&
    new Set(storedQuestionOrder).size === questionIds.length &&
    storedQuestionOrder.every((id) => typeof id === "string" && questionIds.includes(id))
      ? storedQuestionOrder as string[]
      : questionIds;
  const storedOptionOrders = attempt.optionOrders;
  const optionOrders: Record<string, number[]> = {};
  for (const question of questions) {
    const id = String(question.id);
    const storedOrder =
      storedOptionOrders && typeof storedOptionOrders === "object"
        ? (storedOptionOrders as Record<string, unknown>)[id]
        : null;
    optionOrders[id] =
      Array.isArray(storedOrder) &&
      storedOrder.length === question.options.length &&
      new Set(storedOrder).size === question.options.length &&
      storedOrder.every((index) => Number.isInteger(index) && index >= 0 && index < question.options.length)
        ? storedOrder as number[]
        : question.options.map((_, index) => index);
  }
  return { questionOrder, optionOrders };
}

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
    attempts: [] as StudentAttempt[],
  };
}

function isDevelopmentDemoStudent(userId: string) {
  return userId === "demo-student" && process.env.NODE_ENV !== "production";
}

async function findActiveStudentAccount(userId: string, schoolId: string) {
  if (!/^[a-f\d]{24}$/i.test(userId)) {
    return null;
  }
  const account = await new AccountModel(await getDatabase()).findById(userId);
  if (
    !account ||
    account.role !== "student" ||
    account.schoolId !== schoolId ||
    !account.isActive
  ) {
    return null;
  }
  return account;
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
      attempts: [] as StudentAttempt[],
    };
  }

  if (isDevelopmentDemoStudent(session.user.id)) {
    return localStudentDataFallback();
  }
  if (
    !process.env.MONGODB_URI ||
    !process.env.MONGODB_DB_NAME ||
    !/^[a-f\d]{24}$/i.test(session.user.id)
  ) {
    return {
      error: "Student assessment data is unavailable without a verified database account.",
      source: "database" as const,
      student: null,
      assessments: [] as TeacherAssessment[],
      mcqs: [] as TeacherMcq[],
      attempts: [] as StudentAttempt[],
    };
  }

  const database = await getDatabase();
  const account = await findActiveStudentAccount(session.user.id, session.user.schoolId);
  if (
    !account ||
    !account.classId ||
    !account.rollNumber
  ) {
    return {
      error: "Your student profile or class assignment could not be found.",
      source: "database" as const,
      student: null,
      assessments: [] as TeacherAssessment[],
      mcqs: [] as TeacherMcq[],
      attempts: [] as StudentAttempt[],
    };
  }

  const storedAssessments = await database
    .collection("teacher_assessments")
    .find({
      schoolId: account.schoolId,
      classId: account.classId,
      active: true,
      subject: { $in: account.subjects ?? [] },
      $or: [
        { assignedStudentIds: { $exists: false } },
        { assignedStudentIds: { $size: 0 } },
        { assignedStudentIds: session.user.id },
      ],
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
  const storedAttempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: account.schoolId,
    studentId: session.user.id,
  }).sort({ startedAt: -1, _id: -1 }).toArray();
  const historyAssessmentIds = [
    ...new Set(storedAttempts.map((attempt) => String(attempt.assessmentId))),
  ];
  const historyAssessments = historyAssessmentIds.length
    ? await database.collection("teacher_assessments").find({
        schoolId: account.schoolId,
        id: { $in: historyAssessmentIds },
      }).toArray()
    : [];
  const historyTitles = new Map(
    historyAssessments.map((assessment) => [
      String(assessment.id),
      String(assessment.title),
    ]),
  );
  const historyShowAnswers = new Map(
    historyAssessments.map((assessment) => [
      String(assessment.id),
      assessment.showAnswers === true,
    ]),
  );
  const historyMarksPerQuestion = new Map(
    historyAssessments.map((assessment) => [
      String(assessment.id),
      typeof assessment.marksPerQuestion === "number"
        ? assessment.marksPerQuestion
        : 1,
    ]),
  );
  const historySubjectiveMaximumMarks = new Map(
    historyAssessments.map((assessment) => [
      String(assessment.id),
      typeof assessment.subjectiveMaximumMarks === "number"
        ? assessment.subjectiveMaximumMarks
        : 0,
    ]),
  );
  const historyMcqs = historyAssessmentIds.length
    ? await database.collection("teacher_mcqs").find({
        schoolId: account.schoolId,
        assessmentId: { $in: historyAssessmentIds },
      }).toArray()
    : [];
  const historyQuestionsByAssessment = new Map<string, typeof historyMcqs>();
  for (const mcq of historyMcqs) {
    const assessmentId = String(mcq.assessmentId);
    historyQuestionsByAssessment.set(assessmentId, [
      ...(historyQuestionsByAssessment.get(assessmentId) ?? []),
      mcq,
    ]);
  }
  const legacyAttemptNumbers = new Map<string, number>();
  const attemptCountsByAssessment = new Map<string, number>();
  for (const attempt of storedAttempts) {
    const assessmentId = String(attempt.assessmentId);
    attemptCountsByAssessment.set(
      assessmentId,
      (attemptCountsByAssessment.get(assessmentId) ?? 0) + 1,
    );
  }
  const studentAttempts: StudentAttempt[] = storedAttempts.map((attempt) => {
    const assessmentId = String(attempt.assessmentId);
    const attemptNumber =
      typeof attempt.attemptNumber === "number"
        ? attempt.attemptNumber
        : (legacyAttemptNumbers.get(assessmentId) ?? 0) + 1;
    legacyAttemptNumbers.set(assessmentId, attemptNumber);
    const answers =
      attempt.answers &&
      typeof attempt.answers === "object" &&
      !Array.isArray(attempt.answers)
        ? (attempt.answers as Record<string, number>)
        : {};
    const questions = historyQuestionsByAssessment.get(assessmentId) ?? [];
    const calculated = calculateAssessmentScore(
      questions,
      answers,
      historyMarksPerQuestion.get(assessmentId) ?? 1,
      typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
      historySubjectiveMaximumMarks.get(assessmentId) ?? 0,
    );
    const endedAt = attempt.endedAt ?? attempt.updatedAt ?? attempt.startedAt;
    const status = String(attempt.status);
    const reason =
      attempt.endReason === "keyboard" ||
      attempt.endReason === "mouse-left" ||
      attempt.endReason === "time-ended" ||
      attempt.endReason === "teacher-ended"
        ? attempt.endReason
        : status === "completed"
          ? "completed"
          : status === "closed"
            ? "teacher-ended"
            : "time-ended";
    return {
      id: String(attempt._id),
      assessmentId,
      assessmentTitle:
        typeof attempt.assessmentTitle === "string"
          ? attempt.assessmentTitle
          : historyTitles.get(assessmentId) ?? "Assessment",
      studentRollNumber: account.rollNumber ?? "",
      answers,
      score: calculated.score,
      mcqScore: calculated.mcqScore,
      subjectiveMarks: calculated.subjectiveMarks,
      totalQuestions: calculated.totalQuestions,
      totalMarks: calculated.totalMarks,
      percentage: calculated.percentage,
      submittedAt:
        endedAt instanceof Date ? endedAt.toISOString() : String(endedAt ?? ""),
      reason,
      attemptNumber,
      attemptCount: attemptCountsByAssessment.get(assessmentId) ?? 1,
      showAnswers:
        status === "completed" &&
        attempt.questionIndex === questions.length - 1 &&
        (attempt.showAnswers === true ||
          (attempt.showAnswers === undefined &&
            historyShowAnswers.get(assessmentId) === true)),
      status:
        status === "in_progress" ||
        status === "completed" ||
        status === "interrupted" ||
        status === "expired" ||
        status === "closed"
          ? status
          : "interrupted",
    };
  });
  const latestAttemptsByAssessment = new Map<string, StudentAttempt>();
  for (const attempt of studentAttempts) {
    if (!latestAttemptsByAssessment.has(attempt.assessmentId)) {
      latestAttemptsByAssessment.set(attempt.assessmentId, attempt);
    }
  }
  const summarizedAttempts = [...latestAttemptsByAssessment.values()].map((attempt) => ({
    ...attempt,
    restartCount: Math.max((attempt.attemptCount ?? 1) - 1, 0),
  }));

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
      marksPerQuestion:
        typeof assessment.marksPerQuestion === "number"
          ? assessment.marksPerQuestion
          : 1,
      subjectiveMaximumMarks:
        typeof assessment.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
      active: true,
      createdAt: String(assessment.createdAt),
    })),
    mcqs: storedMcqs.map((mcq) => ({
      id: String(mcq.id),
      assessmentId: String(mcq.assessmentId),
      question: String(mcq.question),
      options: Array.isArray(mcq.options) ? mcq.options.map(String) : [],
      ...(typeof mcq.scenarioId === "string" ? { scenarioId: mcq.scenarioId } : {}),
      ...(typeof mcq.scenarioText === "string"
        ? { scenarioText: mcq.scenarioText }
        : {}),
      ...(typeof mcq.scenarioImageUrl === "string"
        ? { scenarioImageUrl: mcq.scenarioImageUrl }
        : {}),
    })),
    attempts: summarizedAttempts,
  };
}

export async function loadStudentAttemptReview(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized.", review: null };
  }
  const parsed = z.object({
    attemptId: z.string().regex(/^[a-f\d]{24}$/i),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment attempt.", review: null };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Answer review is unavailable without a database.", review: null };
  }
  const account = await findActiveStudentAccount(session.user.id, session.user.schoolId);
  if (!account) {
    return { error: "Your student account is inactive or could not be found.", review: null };
  }

  const database = await getDatabase();
  const attempt = await database.collection("teacher_assessment_attempts").findOne({
    _id: new ObjectId(parsed.data.attemptId),
    schoolId: session.user.schoolId,
    studentId: session.user.id,
    status: "completed",
  });
  if (!attempt) {
    return { error: "Only your completed assessments can be reviewed.", review: null };
  }
  const assessment = await database.collection("teacher_assessments").findOne({
    id: attempt.assessmentId,
    schoolId: session.user.schoolId,
  });
  const canShowAnswers =
    attempt.showAnswers === true ||
    (attempt.showAnswers === undefined && assessment?.showAnswers === true);
  if (!assessment || !canShowAnswers) {
    return { error: "Answer review is disabled for this assessment.", review: null };
  }

  const storedQuestions = await database.collection<{
    id: string;
    question: string;
    options: string[];
    scenarioId?: string;
    scenarioText?: string;
    scenarioImageUrl?: string;
    correctOption?: number;
  }>("teacher_mcqs").find({
    schoolId: session.user.schoolId,
    assessmentId: String(attempt.assessmentId),
  }).sort({ createdAt: 1 }).toArray();
  if (
    attempt.endReason !== "completed" ||
    attempt.questionIndex !== storedQuestions.length - 1
  ) {
    return {
      error: "Answer review is available only after submitting from the final question.",
      review: null,
    };
  }
  const questionIds = storedQuestions.map((question) => String(question.id));
  const storedQuestionOrder = attempt.questionOrder;
  const questionOrder =
    Array.isArray(storedQuestionOrder) &&
    storedQuestionOrder.length === questionIds.length &&
    new Set(storedQuestionOrder).size === questionIds.length &&
    storedQuestionOrder.every((id) => typeof id === "string" && questionIds.includes(id))
      ? storedQuestionOrder as string[]
      : questionIds;
  const storedOptionOrders =
    attempt.optionOrders && typeof attempt.optionOrders === "object"
      ? attempt.optionOrders as Record<string, unknown>
      : {};
  const optionOrders: Record<string, number[]> = {};
  for (const question of storedQuestions) {
    const id = String(question.id);
    const storedOrder = storedOptionOrders[id];
    optionOrders[id] =
      Array.isArray(storedOrder) &&
      storedOrder.length === question.options.length &&
      new Set(storedOrder).size === question.options.length &&
      storedOrder.every(
        (index) => Number.isInteger(index) && index >= 0 && index < question.options.length,
      )
        ? storedOrder as number[]
        : question.options.map((_, index) => index);
  }
  const answers =
    attempt.answers &&
    typeof attempt.answers === "object" &&
    !Array.isArray(attempt.answers)
      ? attempt.answers as Record<string, number>
      : {};
  const marksPerQuestion =
    typeof assessment.marksPerQuestion === "number"
      ? assessment.marksPerQuestion
      : 1;
  const calculated = calculateAssessmentScore(
    storedQuestions,
    answers,
    marksPerQuestion,
    typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
    typeof assessment.subjectiveMaximumMarks === "number"
      ? assessment.subjectiveMaximumMarks
      : 0,
  );

  return {
    error: null,
    review: {
      assessmentTitle: String(assessment.title),
      answers,
      questionOrder,
      optionOrders,
      questions: storedQuestions.map((question) => ({
        id: String(question.id),
        assessmentId: String(attempt.assessmentId),
        question: String(question.question),
        options: Array.isArray(question.options) ? question.options.map(String) : [],
        ...(typeof question.scenarioId === "string"
          ? { scenarioId: question.scenarioId }
          : {}),
        ...(typeof question.scenarioText === "string"
          ? { scenarioText: question.scenarioText }
          : {}),
        ...(typeof question.scenarioImageUrl === "string"
          ? { scenarioImageUrl: question.scenarioImageUrl }
          : {}),
        ...(typeof question.correctOption === "number"
          ? { correctOption: question.correctOption }
          : {}),
      })),
      score: calculated.score,
      totalQuestions: calculated.totalQuestions,
      totalMarks: calculated.totalMarks,
      marksPerQuestion,
      subjectiveMaximumMarks:
        typeof assessment.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
    },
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
    if (!isDevelopmentDemoStudent(session.user.id)) {
      return { error: "Assessments cannot be started without a database." };
    }
    return {
      error: null,
      startedAt: new Date().toISOString(),
      remainingSeconds: null,
      answers: {},
      questionIndex: 0,
      questionOrder: [],
      optionOrders: {},
      attemptId: null,
    };
  }
  if (!/^[a-f\d]{24}$/i.test(session.user.id)) {
    return { error: "Your student account could not be verified." };
  }

  const database = await getDatabase();
  const account = await findActiveStudentAccount(session.user.id, session.user.schoolId);
  if (
    !account ||
    !account.classId
  ) {
    return { error: "Your student profile or class assignment could not be found." };
  }

  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: account.schoolId,
    classId: account.classId,
    active: true,
    subject: { $in: account.subjects ?? [] },
    $or: [
      { assignedStudentIds: { $exists: false } },
      { assignedStudentIds: { $size: 0 } },
      { assignedStudentIds: session.user.id },
    ],
  });
  if (!assessment) {
    return { error: "This assessment is not active for your class." };
  }

  const questions = await database.collection<AssessmentQuestion>("teacher_mcqs").find(
    {
      schoolId: account.schoolId,
      assessmentId: parsed.data.assessmentId,
    },
    { projection: { id: 1, options: 1 } },
  ).toArray();
  const attempts = database.collection("teacher_assessment_attempts");
  await attempts.createIndex(
    { schoolId: 1, assessmentId: 1, studentId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: "in_progress" },
      name: "one_in_progress_attempt_per_student_assessment",
    },
  );
  const existingAttempt = await attempts.find({
    schoolId: account.schoolId,
    assessmentId: parsed.data.assessmentId,
    studentId: session.user.id,
    status: { $in: ["in_progress", "interrupted"] },
  }).sort({ startedAt: -1 }).limit(1).next();
  if (existingAttempt) {
    if (existingAttempt.status !== "in_progress") {
      return { error: "Your teacher must restart this assessment before you can continue." };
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
    const questionVariant = readQuestionVariant(existingAttempt, questions);
    await attempts.updateOne(
      { _id: existingAttempt._id, studentId: session.user.id },
      { $set: questionVariant },
    );
    return {
      error: null,
      startedAt: startedAtDate.toISOString(),
      attemptId: String(existingAttempt._id),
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
      ...questionVariant,
    };
  }

  const startedAt = new Date();
  const durationMinutes =
    typeof assessment.durationMinutes === "number" ? assessment.durationMinutes : 45;
  let loginLocation = account.latestLoginLocation;
  if (loginLocation && !loginLocation.label) {
    const label = await resolveLocationLabel(
      loginLocation.latitude,
      loginLocation.longitude,
    );
    if (label) {
      await new AccountModel(database).updateLoginLocationLabel(
        account._id.toString(),
        loginLocation.latitude,
        loginLocation.longitude,
        label,
      );
      loginLocation = { ...loginLocation, label };
    }
  } else if (!loginLocation && parsed.data.location) {
    const location = parsed.data.location;
    const label =
      location.label ??
      await resolveLocationLabel(location.latitude, location.longitude);
    loginLocation = {
      latitude: location.latitude,
      longitude: location.longitude,
      capturedAt: new Date(location.capturedAt),
      ...(label ? { label } : {}),
    };
    await database.collection("users").updateOne(
      { _id: account._id, role: "student", schoolId: account.schoolId },
      { $set: { latestLoginLocation: loginLocation } },
    );
  }
  const attemptLocation = loginLocation
    ? {
        latitude: loginLocation.latitude,
        longitude: loginLocation.longitude,
        ...(loginLocation.label ? { label: loginLocation.label } : {}),
        capturedAt: loginLocation.capturedAt.toISOString(),
      }
    : parsed.data.location ?? null;
  const previousAttemptCount = await attempts.countDocuments({
    schoolId: account.schoolId,
    assessmentId: parsed.data.assessmentId,
    studentId: session.user.id,
  });
  const questionVariant = createQuestionVariant(questions);
  let insertedAttemptId: string;
  try {
    const insertedAttempt = await attempts.insertOne({
      schoolId: account.schoolId,
      assessmentId: parsed.data.assessmentId,
      assessmentTitle: String(assessment.title),
      studentId: session.user.id,
      studentRollNumber: account.rollNumber,
      attemptNumber: previousAttemptCount + 1,
      status: "in_progress",
      startedAt,
      updatedAt: startedAt,
      remainingSeconds: durationMinutes * 60,
      questionIndex: 0,
      answers: {},
      showAnswers: assessment.showAnswers === true,
      ...questionVariant,
      location: attemptLocation,
      createdAt: startedAt,
    });
    insertedAttemptId = insertedAttempt.insertedId.toString();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return {
        error: "An attempt is already active in another browser. Refresh to continue it.",
      };
    }
    throw error;
  }
  return {
    error: null,
    startedAt: startedAt.toISOString(),
    attemptId: insertedAttemptId,
    remainingSeconds: durationMinutes * 60,
    answers: {},
    questionIndex: 0,
    ...questionVariant,
  };
}

export async function finishStudentAssessment(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({
    assessmentId: z.string().min(1),
    attemptId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
    reason: z.enum(["completed", "time-ended", "keyboard", "mouse-left"]),
    remainingSeconds: z.number().int().min(0).max(10800),
    answers: z.record(z.string(), z.number().int().min(0).max(3)),
    questionIndex: z.number().int().min(0).max(1000),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return isDevelopmentDemoStudent(session.user.id)
      ? { error: null }
      : { error: "Assessment results cannot be saved without a database." };
  }
  if (!parsed.data.attemptId || !ObjectId.isValid(parsed.data.attemptId)) {
    return { error: "Your in-progress assessment could not be verified." };
  }

  if (!(await findActiveStudentAccount(session.user.id, session.user.schoolId))) {
    return { error: "Your student account is inactive or could not be found." };
  }
  const database = await getDatabase();
  const now = new Date();
  const attempts = database.collection("teacher_assessment_attempts");
  const filter = {
    _id: new ObjectId(parsed.data.attemptId),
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
  const questions = await database.collection("teacher_mcqs").find(
    {
      schoolId: session.user.schoolId,
      assessmentId: parsed.data.assessmentId,
    },
    { projection: { id: 1, correctOption: 1 } },
  ).toArray();
  if (
    parsed.data.reason === "completed" &&
    (questions.length === 0 || parsed.data.questionIndex !== questions.length - 1)
  ) {
    return { error: "Submit the assessment from the final question." };
  }
  const marksPerQuestion =
    typeof assessment?.marksPerQuestion === "number"
      ? assessment.marksPerQuestion
      : 1;
  const calculated = calculateAssessmentScore(
    questions,
    parsed.data.answers,
    marksPerQuestion,
    typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
    typeof assessment?.subjectiveMaximumMarks === "number"
      ? assessment.subjectiveMaximumMarks
      : 0,
  );
  const result = await attempts.updateOne(
    filter,
    {
      $set: {
        status,
        endReason: parsed.data.reason,
        assessmentTitle: String(assessment?.title ?? attempt.assessmentTitle ?? "Assessment"),
        score: calculated.score,
        totalQuestions: questions.length,
        totalMarks: calculated.totalMarks,
        percentage: calculated.percentage,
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
  return {
    error: null,
    score: calculated.score,
    totalQuestions: questions.length,
    totalMarks: calculated.totalMarks,
    percentage: calculated.percentage,
    showAnswers:
      attempt.showAnswers === true ||
      (attempt.showAnswers === undefined && assessment?.showAnswers === true),
  };
}

export async function saveStudentAssessmentProgress(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({
    assessmentId: z.string().min(1),
    attemptId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
    answers: z.record(z.string(), z.number().int().min(0).max(3)),
    questionIndex: z.number().int().min(0).max(1000),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment progress." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return isDevelopmentDemoStudent(session.user.id)
      ? { error: null }
      : { error: "Assessment progress cannot be saved without a database." };
  }
  if (!parsed.data.attemptId || !ObjectId.isValid(parsed.data.attemptId)) {
    return { error: "Your in-progress assessment could not be verified." };
  }

  const database = await getDatabase();
  if (!(await findActiveStudentAccount(session.user.id, session.user.schoolId))) {
    return { error: "Your student account is inactive or could not be found." };
  }
  const result = await database
    .collection("teacher_assessment_attempts")
    .updateOne(
      {
        _id: new ObjectId(parsed.data.attemptId),
        schoolId: session.user.schoolId,
        assessmentId: parsed.data.assessmentId,
        studentId: session.user.id,
        status: "in_progress",
      },
      {
        $set: {
          answers: parsed.data.answers,
          questionIndex: parsed.data.questionIndex,
          updatedAt: new Date(),
        },
      },
    );
  return result.matchedCount
    ? { error: null }
    : { error: "This assessment has ended and can no longer be changed." };
}

export async function loadStudentAttemptStatus(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized.", status: null, attemptId: null };
  }
  const parsed = z.object({ assessmentId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid assessment.", status: null, attemptId: null };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return isDevelopmentDemoStudent(session.user.id)
      ? { error: null, status: "in_progress", attemptId: null }
      : { error: "Assessment status is unavailable without a database.", status: null, attemptId: null };
  }

  const database = await getDatabase();
  if (!(await findActiveStudentAccount(session.user.id, session.user.schoolId))) {
    return { error: "Your student account is inactive or could not be found.", status: null, attemptId: null };
  }
  const attempt = await database
    .collection("teacher_assessment_attempts")
    .findOne(
      {
        schoolId: session.user.schoolId,
        assessmentId: parsed.data.assessmentId,
        studentId: session.user.id,
      },
      { projection: { status: 1 }, sort: { startedAt: -1 } },
    );
  return {
    error: null,
    status: typeof attempt?.status === "string" ? attempt.status : null,
    attemptId: attempt ? String(attempt._id) : null,
  };
}

export async function loadStudentRestartRequest() {
  const session = await auth();
  if (session?.user.role !== "student" || !session.user.schoolId) {
    return { error: "Unauthorized.", attempt: null };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return isDevelopmentDemoStudent(session.user.id)
      ? { error: null, attempt: null }
      : { error: "Restart status is unavailable without a database.", attempt: null };
  }

  if (!(await findActiveStudentAccount(session.user.id, session.user.schoolId))) {
    return { error: "Your student account is inactive or could not be found.", attempt: null };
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
  if (remainingSeconds <= 0) {
    await attempts.updateOne(
      { _id: attempt._id, studentId: session.user.id, status: "in_progress" },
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
    return { error: null, attempt: null };
  }
  return {
    error: null,
    attempt: {
      assessmentId: String(attempt.assessmentId),
    },
  };
}
