"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { ObjectId } from "mongodb";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import {
  loadTeacherAssignment,
  teacherCanAccessAssessment,
  teacherCanViewAssessmentScores,
} from "@/lib/server/teacher-scope";
import { AccountModel } from "@backend/models/account.model";
import { resolveLocationLabel } from "@backend/services/auth.service";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { SchoolModel } from "@backend/models/school.model";
import { calculateAssessmentScore } from "@/lib/assessment-scoring";
import { getDefaultPlatformSettings } from "@/lib/platform-settings";
import { PlatformSettingsModel } from "@backend/models/platform-settings.model";
import { getSchoolLogoUrl } from "@/lib/server/school-branding";

const assessmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  classId: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  kind: z.enum(["test", "paper"]),
  showAnswers: z.boolean(),
  durationMinutes: z.number().int().min(1).max(180),
  marksPerQuestion: z.number().positive().max(1000)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8)
    .default(1),
  subjectiveMaximumMarks: z.number().min(0).max(10000)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8)
    .default(0),
  active: z.boolean().optional(),
  createdAt: z.string(),
});

type TeacherScoreReportRow = {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string;
  attemptNumber: number;
  attemptCount: number;
  status: string;
  score: number;
  mcqScore: number;
  subjectiveMarks: number;
  totalQuestions: number;
  totalMarks: number;
  percentage: number;
  submittedAt: string;
  position: number;
  testScores: Array<{
    assessmentId: string;
    title: string;
    subject: string;
    kind: "test" | "paper";
    attempts: number;
    mcqScore: number;
    subjectiveMarks: number;
    score: number;
    totalMarks: number;
    percentage: number;
  }>;
  allTestsScore: number;
  allTestsTotalMarks: number;
  allTestsPercentage: number;
  allTestsPosition: number;
};

function shuffle<T>(items: T[]) {
  const shuffledItems = [...items];
  for (let index = shuffledItems.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [shuffledItems[index], shuffledItems[swapIndex]] = [
      shuffledItems[swapIndex],
      shuffledItems[index],
    ];
  }
  return shuffledItems;
}

function shuffleDifferent<T>(items: T[], previousOrder: unknown) {
  const shuffledItems = shuffle(items);
  if (
    shuffledItems.length > 1 &&
    Array.isArray(previousOrder) &&
    previousOrder.length === shuffledItems.length &&
    previousOrder.every((item, index) => item === shuffledItems[index])
  ) {
    [shuffledItems[0], shuffledItems[1]] = [shuffledItems[1], shuffledItems[0]];
  }
  return shuffledItems;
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
  const classes = assignment.classAssignments.flatMap((classAssignment) => {
    const classGroup = storedClasses.find((item) => item.id === classAssignment.classId);
    if (!classGroup) return [];
    return [{
      id: classAssignment.classId,
      name: String(classGroup.name ?? ""),
      section: String(classGroup.section ?? ""),
      subjects: classAssignment.subjects,
      isClassTeacher: classAssignment.isClassTeacher,
    }];
  });
  if (!classes.length) {
    return { error: "Your assigned classes could not be found in your school.", teacher: null, classes: [] };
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
      classAssignments: assignment.classAssignments,
    },
    classes,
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
  const matchingAssignment = assignment?.classAssignments.find(
    (classAssignment) =>
      classAssignment.classId === parsed.data.classId &&
      classAssignment.subjects.some(
        (subject) => subject.toLowerCase() === parsed.data.subject.toLowerCase(),
      ),
  );
  if (
    !assignment || !matchingAssignment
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
  const canonicalSubject = matchingAssignment.subjects.find(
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
  const classTeacherClassIds = assignment.classAssignments
    .filter((item) => item.isClassTeacher)
    .map((item) => item.classId);
  const assessmentQuery = {
    schoolId: session.user.schoolId,
    $or: [
      {
        teacherId: session.user.id,
        classId: { $in: assignment.classAssignments.map((item) => item.classId) },
        subject: {
          $in: [...new Set(assignment.classAssignments.flatMap((item) => item.subjects))],
        },
      },
      ...(classTeacherClassIds.length
        ? [{ classId: { $in: classTeacherClassIds } }]
        : []),
    ],
  };
  const assessments = await database.collection("teacher_assessments").find(
    assessmentQuery,
  ).sort({ createdAtDocument: -1 }).toArray();
  const accessibleAssessments = assessments.filter((assessment) =>
    teacherCanViewAssessmentScores(assignment, assessment) &&
    (assessment.teacherId === session.user.id ||
      classTeacherClassIds.includes(String(assessment.classId))),
  );
  const assessmentIds = accessibleAssessments.map((assessment) => String(assessment.id));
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
    assessments: accessibleAssessments.map((assessment) => ({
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
        typeof assessment?.marksPerQuestion === "number"
          ? assessment.marksPerQuestion
          : 1,
      subjectiveMaximumMarks:
        typeof assessment.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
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
      classId: assessment?.classId,
      subject: assessment?.subject,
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
    const result = calculateAssessmentScore(
      questions,
      attempt.answers,
      typeof assessment?.marksPerQuestion === "number"
        ? assessment.marksPerQuestion
        : 1,
      typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
      typeof assessment?.subjectiveMaximumMarks === "number"
        ? assessment.subjectiveMaximumMarks
        : 0,
    );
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
  if (!assessment || !teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "Assessment not found in your assigned classes.", attempts: [] };
  }

  const attempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["in_progress", "interrupted", "expired", "completed", "closed"] },
  }).sort({ startedAt: -1, _id: -1 }).toArray();
  const attemptCountsByStudent = new Map<string, number>();
  const latestAttemptIdByStudent = new Map<string, string>();
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    attemptCountsByStudent.set(
      studentId,
      (attemptCountsByStudent.get(studentId) ?? 0) + 1,
    );
    if (!latestAttemptIdByStudent.has(studentId)) {
      latestAttemptIdByStudent.set(studentId, String(attempt._id));
    }
  }
  const latestAttempts = attempts.filter(
    (attempt) => latestAttemptIdByStudent.get(String(attempt.studentId)) === String(attempt._id),
  );
  const studentIds = latestAttempts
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
  const attemptsCollection = database.collection("teacher_assessment_attempts");
  const locationLookups = new Map<string, Promise<string | undefined>>();
  const locationByAttemptId = new Map<
    string,
    {
      latitude: number;
      longitude: number;
      label?: string;
      accuracy?: number;
      capturedAt?: string | Date;
    } | null
  >();
  await Promise.all(latestAttempts.map(async (attempt) => {
    const student = studentsById.get(String(attempt.studentId));
    const location = attempt.location ?? student?.latestLoginLocation;
    if (
      !location ||
      typeof location.latitude !== "number" ||
      typeof location.longitude !== "number"
    ) {
      locationByAttemptId.set(String(attempt._id), null);
      return;
    }

    let resolvedLocation = location as {
      latitude: number;
      longitude: number;
      label?: string;
      accuracy?: number;
      capturedAt?: string | Date;
    };
    const lastLocationCheck = attempt.locationLabelCheckedAt
      ? new Date(String(attempt.locationLabelCheckedAt)).getTime()
      : Number.NaN;
    const shouldRetryLocationLookup =
      !Number.isFinite(lastLocationCheck) ||
      Date.now() - lastLocationCheck >= 60 * 60 * 1000;
    if (!resolvedLocation.label && shouldRetryLocationLookup) {
      const locationKey = `${resolvedLocation.latitude},${resolvedLocation.longitude}`;
      let labelLookup = locationLookups.get(locationKey);
      if (!labelLookup) {
        labelLookup = resolveLocationLabel(
          resolvedLocation.latitude,
          resolvedLocation.longitude,
        );
        locationLookups.set(locationKey, labelLookup);
      }
      const label = await labelLookup;
      resolvedLocation = {
        ...resolvedLocation,
        ...(label ? { label } : {}),
      };
      await attemptsCollection.updateOne(
        { _id: attempt._id, locationLabelCheckedAt: { $exists: false } },
        {
          $set: {
            location: resolvedLocation,
            locationLabelCheckedAt: new Date(),
          },
        },
      );
      if (
        label &&
        student?.latestLoginLocation?.latitude === resolvedLocation.latitude &&
        student.latestLoginLocation.longitude === resolvedLocation.longitude
      ) {
        await new AccountModel(database).updateLoginLocationLabel(
          student._id.toString(),
          resolvedLocation.latitude,
          resolvedLocation.longitude,
          label,
        );
      }
    }
    locationByAttemptId.set(String(attempt._id), resolvedLocation);
  }));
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
    attempts: latestAttempts.flatMap((attempt) => {
      const student = studentsById.get(String(attempt.studentId));
      if (!student) return [];
      const location = locationByAttemptId.get(String(attempt._id)) ?? null;
      const calculated = calculateAssessmentScore(
        questions,
        attempt.answers,
        typeof assessment?.marksPerQuestion === "number"
          ? assessment.marksPerQuestion
          : 1,
        typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
        typeof assessment?.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
      );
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
        restartCount: Math.max(
          (attemptCountsByStudent.get(String(attempt.studentId)) ?? 1) - 1,
          0,
        ),
        canRestart:
          assessment.active === true &&
          attempt.status !== "in_progress" &&
          latestAttemptIdByStudent.get(String(attempt.studentId)) === String(attempt._id) &&
          !attempt.restartIssuedAt,
        score: isFinished ? calculated.score : null,
        totalQuestions: isFinished ? calculated.totalQuestions : null,
        totalMarks: isFinished ? calculated.totalMarks : null,
        percentage: isFinished ? calculated.percentage : null,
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
    return { error: "Unauthorized.", assessment: null, attempts: [], allAssessments: [] };
  }
  const parsed = z.object({
    assessmentId: z.string().min(1),
    completeKind: z.enum(["test", "paper"]).optional(),
    fromDate: z.string().datetime().optional(),
    toDateExclusive: z.string().datetime().optional(),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid score report filters.", assessment: null, attempts: [], allAssessments: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Score reports are unavailable without a database.", assessment: null, attempts: [], allAssessments: [] };
  }

  const database = await getDatabase();
  const platformSettings = await new PlatformSettingsModel(database).get();
  const passingPercentage =
    platformSettings?.passingPercentage ??
    getDefaultPlatformSettings().passingPercentage;
  const assessment = await database.collection("teacher_assessments").findOne({
    id: parsed.data.assessmentId,
    schoolId: session.user.schoolId,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  const isClassTeacher = Boolean(
    assignment?.classAssignments.some(
      (item) => item.classId === assessment?.classId && item.isClassTeacher,
    ),
  );
  if (
    !assessment ||
    !teacherCanViewAssessmentScores(assignment, assessment) ||
    (assessment.teacherId !== session.user.id && !isClassTeacher)
  ) {
    return { error: "Assessment not found in your assigned classes.", assessment: null, attempts: [], allAssessments: [] };
  }

  const attempts = await database.collection("teacher_assessment_attempts").find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["completed", "interrupted", "expired", "closed"] },
  }).sort({ startedAt: 1 }).toArray();
  const students = await database.collection("users").find(
        {
          schoolId: session.user.schoolId,
          role: "student",
          classId: assessment.classId,
          isActive: true,
        },
        { projection: { name: 1, rollNumber: 1 } },
      ).sort({ rollNumber: 1, name: 1 }).toArray();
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
  const from = parsed.data.fromDate ? new Date(parsed.data.fromDate) : null;
  const until = parsed.data.toDateExclusive
    ? new Date(parsed.data.toDateExclusive)
    : null;
  if (
    (from && Number.isNaN(from.getTime())) ||
    (until && Number.isNaN(until.getTime())) ||
    (from && until && from > until)
  ) {
    return { error: "Choose a valid date range.", assessment: null, attempts: [], allAssessments: [] };
  }
  const latestAttemptByStudent = new Map<string, (typeof attempts)[number]>();
  for (const attempt of attempts) {
    const studentId = String(attempt.studentId);
    latestAttemptByStudent.set(studentId, attempt);
  }

  const reportRows: TeacherScoreReportRow[] = [];
  for (const [studentId, attempt] of latestAttemptByStudent) {
    const dateValue = attempt.endedAt ?? attempt.updatedAt ?? attempt.startedAt;
    const endedAt = dateValue instanceof Date ? dateValue : new Date(String(dateValue));
    if (
      !parsed.data.completeKind &&
      Number.isNaN(endedAt.getTime()) ||
      (!parsed.data.completeKind && from && endedAt < from) ||
      (!parsed.data.completeKind && until && endedAt >= until)
    ) {
      continue;
    }
    const student = studentsById.get(studentId);
    if (!student) continue;
    const calculated = calculateAssessmentScore(
      questions,
      attempt.answers,
      typeof assessment.marksPerQuestion === "number"
        ? assessment.marksPerQuestion
        : 1,
      typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
      typeof assessment.subjectiveMaximumMarks === "number"
        ? assessment.subjectiveMaximumMarks
        : 0,
    );
    reportRows.push({
      id: String(attempt._id),
      studentId,
      name: String(student.name),
      rollNumber: String(student.rollNumber ?? attempt.studentRollNumber ?? ""),
      attemptNumber: typeof attempt.attemptNumber === "number" ? attempt.attemptNumber : 1,
      attemptCount: totalAttemptsByStudent.get(studentId) ?? 1,
      status: String(attempt.status),
      score: calculated.score,
      mcqScore: calculated.mcqScore,
      subjectiveMarks: calculated.subjectiveMarks,
      totalQuestions: calculated.totalQuestions,
      totalMarks: calculated.totalMarks,
      percentage: calculated.percentage,
      submittedAt: endedAt.toISOString(),
      position: 0,
      testScores: [],
      allTestsScore: 0,
      allTestsTotalMarks: 0,
      allTestsPercentage: 0,
      allTestsPosition: 0,
    });
  }

  const allAssessments = await database.collection("teacher_assessments").find({
    schoolId: session.user.schoolId,
    classId: assessment.classId,
    ...(isClassTeacher
      ? {}
      : { teacherId: session.user.id, subject: assessment.subject }),
    ...(parsed.data.completeKind ? { kind: parsed.data.completeKind } : {}),
  }).sort({ createdAtDocument: 1 }).toArray();
  const allAssessmentIds = allAssessments.map((item) => String(item.id));
  const [allAttempts, allQuestions] = allAssessmentIds.length
    ? await Promise.all([
        database.collection("teacher_assessment_attempts").find({
          schoolId: session.user.schoolId,
          assessmentId: { $in: allAssessmentIds },
          status: { $in: ["completed", "interrupted", "expired", "closed"] },
        }).sort({ startedAt: -1, _id: -1 }).toArray(),
        database.collection("teacher_mcqs").find({
          schoolId: session.user.schoolId,
          assessmentId: { $in: allAssessmentIds },
        }, {
          projection: { id: 1, assessmentId: 1, correctOption: 1 },
        }).toArray(),
      ])
    : [[], []];
  const questionsByAssessment = new Map<string, typeof allQuestions>();
  for (const question of allQuestions) {
    const id = String(question.assessmentId);
    questionsByAssessment.set(id, [
      ...(questionsByAssessment.get(id) ?? []),
      question,
    ]);
  }
  const latestByStudentAndAssessment = new Map<string, (typeof allAttempts)[number]>();
  const attemptsPerStudentAndAssessment = new Map<string, number>();
  for (const attempt of allAttempts) {
    const key = `${String(attempt.studentId)}:${String(attempt.assessmentId)}`;
    attemptsPerStudentAndAssessment.set(key, (attemptsPerStudentAndAssessment.get(key) ?? 0) + 1);
    if (!latestByStudentAndAssessment.has(key)) {
      latestByStudentAndAssessment.set(key, attempt);
    }
  }
  const allScoresByStudent = new Map<string, Array<{
    assessmentId: string;
    title: string;
    subject: string;
    kind: "test" | "paper";
    attempts: number;
    mcqScore: number;
    subjectiveMarks: number;
    score: number;
    totalMarks: number;
    percentage: number;
  }>>();
  for (const [key, attempt] of latestByStudentAndAssessment) {
    const assessmentId = String(attempt.assessmentId);
    const summaryAssessment = allAssessments.find((item) => String(item.id) === assessmentId);
    if (!summaryAssessment) continue;
    const calculated = calculateAssessmentScore(
      questionsByAssessment.get(assessmentId) ?? [],
      attempt.answers,
      typeof summaryAssessment.marksPerQuestion === "number"
        ? summaryAssessment.marksPerQuestion
        : 1,
      typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
      typeof summaryAssessment.subjectiveMaximumMarks === "number"
        ? summaryAssessment.subjectiveMaximumMarks
        : 0,
    );
    const studentId = String(attempt.studentId);
    allScoresByStudent.set(studentId, [
      ...(allScoresByStudent.get(studentId) ?? []),
      {
        assessmentId,
        title: String(summaryAssessment.title),
        subject: String(summaryAssessment.subject),
        kind: summaryAssessment.kind === "paper" ? "paper" as const : "test" as const,
        attempts: attemptsPerStudentAndAssessment.get(key) ?? 1,
        mcqScore: calculated.mcqScore,
        subjectiveMarks: calculated.subjectiveMarks,
        score: calculated.score,
        totalMarks: calculated.totalMarks,
        percentage: calculated.percentage,
      },
    ]);
  }
  const allStudentIds = new Set(
    parsed.data.completeKind
      ? students.map((student) => student._id.toString())
      : allScoresByStudent.keys(),
  );
  const allStudentSummaries = new Map<string, {
    name: string;
    testScores: NonNullable<TeacherScoreReportRow["testScores"]>;
    score: number;
    totalMarks: number;
    percentage: number;
  }>();
  for (const studentId of allStudentIds) {
    const submittedScores = new Map(
      (allScoresByStudent.get(studentId) ?? []).map((score) => [
        score.assessmentId,
        score,
      ]),
    );
    const testScores = allAssessments.map((summaryAssessment) => {
      const assessmentId = String(summaryAssessment.id);
      const submittedScore = submittedScores.get(assessmentId);
      if (submittedScore) return submittedScore;
      const calculated = calculateAssessmentScore(
        questionsByAssessment.get(assessmentId) ?? [],
        {},
        typeof summaryAssessment.marksPerQuestion === "number"
          ? summaryAssessment.marksPerQuestion
          : 1,
        0,
        typeof summaryAssessment.subjectiveMaximumMarks === "number"
          ? summaryAssessment.subjectiveMaximumMarks
          : 0,
      );
      return {
        assessmentId,
        title: String(summaryAssessment.title),
        subject: String(summaryAssessment.subject),
        kind: summaryAssessment.kind === "paper" ? "paper" as const : "test" as const,
        attempts: 0,
        mcqScore: 0,
        subjectiveMarks: 0,
        score: 0,
        totalMarks: calculated.totalMarks,
        percentage: 0,
      };
    });
    const score = Math.round(
      testScores.reduce((total, item) => total + item.score, 0) * 100,
    ) / 100;
    const totalMarks = Math.round(
      testScores.reduce((total, item) => total + item.totalMarks, 0) * 100,
    ) / 100;
    allStudentSummaries.set(studentId, {
      name: String(studentsById.get(studentId)?.name ?? ""),
      testScores,
      score,
      totalMarks,
      percentage: totalMarks ? Math.round((score / totalMarks) * 100) : 0,
    });
  }
  if (parsed.data.completeKind) {
    const includedStudentIds = new Set(reportRows.map((row) => row.studentId));
    for (const student of students) {
      const studentId = student._id.toString();
      if (includedStudentIds.has(studentId)) continue;
      const calculated = calculateAssessmentScore(
        questions,
        {},
        typeof assessment.marksPerQuestion === "number"
          ? assessment.marksPerQuestion
          : 1,
        0,
        typeof assessment.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
      );
      reportRows.push({
        id: studentId,
        studentId,
        name: String(student.name),
        rollNumber: String(student.rollNumber ?? ""),
        attemptNumber: 0,
        attemptCount: totalAttemptsByStudent.get(studentId) ?? 0,
        status: "absent",
        score: 0,
        mcqScore: 0,
        subjectiveMarks: 0,
        totalQuestions: calculated.totalQuestions,
        totalMarks: calculated.totalMarks,
        percentage: 0,
        submittedAt: "",
        position: 0,
        testScores: [],
        allTestsScore: 0,
        allTestsTotalMarks: 0,
        allTestsPercentage: 0,
        allTestsPosition: 0,
      });
    }
  }
  for (const row of reportRows) {
    const summary = allStudentSummaries.get(row.studentId);
    if (!summary) continue;
    row.testScores = summary.testScores;
    row.allTestsScore = summary.score;
    row.allTestsTotalMarks = summary.totalMarks;
    row.allTestsPercentage = summary.percentage;
  }
  reportRows.sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
  let currentPosition = 0;
  let previousScore: number | null = null;
  reportRows.forEach((row, index) => {
    if (row.score !== previousScore) currentPosition = index + 1;
    row.position = currentPosition;
    previousScore = row.score;
  });
  const overallRanks = [...allStudentSummaries.entries()].sort(
    (left, right) =>
      right[1].score - left[1].score ||
      left[1].name.localeCompare(right[1].name),
  );
  currentPosition = 0;
  previousScore = null;
  const overallRankByStudent = new Map<string, number>();
  overallRanks.forEach(([studentId, summary], index) => {
    if (summary.score !== previousScore) currentPosition = index + 1;
    overallRankByStudent.set(studentId, currentPosition);
    previousScore = summary.score;
  });
  for (const row of reportRows) {
    row.allTestsPosition = overallRankByStudent.get(row.studentId) ?? 0;
  }

  let schoolDetails: {
    name: string;
    contactPhone: string;
    contactEmail: string;
    logoDataUrl: string | null;
  } | null = null;
  let classDetails: { name: string; section: string } | null = null;
  if (parsed.data.completeKind) {
    const [school, classes] = await Promise.all([
      new SchoolModel(database).findByCode(session.user.schoolId),
      new SchoolAdminModel(database).list("classes", session.user.schoolId),
    ]);
    if (school) {
      let logoDataUrl: string | null = null;
      const logoUrl = getSchoolLogoUrl(school);
      if (logoUrl) {
        try {
          const pngLogoUrl = logoUrl.includes("f_auto")
            ? logoUrl.replace(/f_auto/g, "f_png")
            : logoUrl.replace("/image/upload/", "/image/upload/f_png/");
          const response = await fetch(pngLogoUrl, { cache: "no-store" });
          if (response.ok && response.headers.get("content-type")?.startsWith("image/png")) {
            const contentType = response.headers.get("content-type") ?? "image/png";
            const buffer = Buffer.from(await response.arrayBuffer());
            logoDataUrl = `data:${contentType};base64,${buffer.toString("base64")}`;
          } else {
            console.error("School logo could not be loaded for teacher score PDF:", response.status);
          }
        } catch (error) {
          console.error("School logo could not be loaded for teacher score PDF:", error);
        }
      }
      schoolDetails = {
        name: school.name,
        contactPhone: school.contactPhone ?? "",
        contactEmail: school.contactEmail ?? "",
        logoDataUrl,
      };
    }
    const classRecord = classes.find((item) => item.id === assessment.classId);
    if (classRecord) {
      classDetails = {
        name: String(classRecord.name ?? ""),
        section: String(classRecord.section ?? ""),
      };
    }
  }

  return {
    error: null,
    assessment: {
      id: String(assessment.id),
      title: String(assessment.title),
      classId: String(assessment.classId),
      subject: String(assessment.subject),
      kind: assessment.kind === "paper" ? "paper" as const : "test" as const,
      canGrade: assessment.teacherId === session.user.id,
      marksPerQuestion:
        typeof assessment.marksPerQuestion === "number"
          ? assessment.marksPerQuestion
          : 1,
      subjectiveMaximumMarks:
        typeof assessment.subjectiveMaximumMarks === "number"
          ? assessment.subjectiveMaximumMarks
          : 0,
      passingPercentage,
    },
    attempts: reportRows,
    allAssessments: allAssessments.map((item) => ({
      id: String(item.id),
      title: String(item.title),
      subject: String(item.subject),
      kind: item.kind === "paper" ? "paper" as const : "test" as const,
    })),
    school: schoolDetails,
    classDetails,
  };
}

export async function saveTeacherSubjectiveMarks(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({
    assessmentId: z.string().min(1),
    attemptId: z.string().regex(/^[a-f\d]{24}$/i),
    marks: z.number().min(0).max(10000)
      .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid subjective marks." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Marks cannot be saved without a database." };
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
    return { error: "Assessment not found in your assigned classes." };
  }
  const maximumMarks =
    typeof assessment?.subjectiveMaximumMarks === "number"
      ? assessment.subjectiveMaximumMarks
      : 0;
  if (parsed.data.marks > maximumMarks) {
    return { error: `Subjective marks cannot exceed ${maximumMarks}.` };
  }
  const attempts = database.collection("teacher_assessment_attempts");
  const attempt = await attempts.findOne({
    _id: new ObjectId(parsed.data.attemptId),
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    status: { $in: ["completed", "interrupted", "expired", "closed"] },
  });
  if (!attempt) {
    return { error: "Student attempt not found." };
  }
  const latestAttempt = await attempts.find({
    schoolId: session.user.schoolId,
    assessmentId: parsed.data.assessmentId,
    studentId: attempt.studentId,
    status: { $in: ["completed", "interrupted", "expired", "closed"] },
  }).sort({ startedAt: -1, _id: -1 }).limit(1).next();
  if (!latestAttempt || String(latestAttempt._id) !== parsed.data.attemptId) {
    return { error: "Only the student's latest attempt can be graded. Refresh the score list." };
  }
  await attempts.updateOne(
    { _id: attempt._id, schoolId: session.user.schoolId },
    { $set: { subjectiveMarks: parsed.data.marks, subjectiveGradedBy: session.user.id, subjectiveGradedAt: new Date(), updatedAt: new Date() } },
  );
  return { error: null };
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
  const attempts = database.collection("teacher_assessment_attempts");
  const attempt = await attempts.findOne({
    _id: new ObjectId(parsed.data.attemptId),
    schoolId: session.user.schoolId,
    status: { $in: ["interrupted", "expired", "completed", "closed"] },
    restartIssuedAt: { $exists: false },
  });
  if (!attempt) {
    return { error: "This attempt cannot be restarted. Refresh and try again." };
  }
  const latestAttempt = await attempts.find({
    schoolId: session.user.schoolId,
    assessmentId: attempt.assessmentId,
    studentId: attempt.studentId,
  }).sort({ startedAt: -1 }).limit(1).next();
  if (!latestAttempt || !latestAttempt._id.equals(attempt._id)) {
    return { error: "Only the student's latest attempt can be restarted." };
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
  if (!assessment || !teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "You cannot restart an assessment outside your assignment." };
  }
  if (assessment.active !== true) {
    return { error: "Activate this assessment before restarting a student attempt." };
  }

  const questions = await database.collection<{
    id: string;
    options: string[];
  }>("teacher_mcqs").find(
    { schoolId: session.user.schoolId, assessmentId: attempt.assessmentId },
    { projection: { id: 1, options: 1 } },
  ).toArray();
  const durationMinutes =
    typeof assessment.durationMinutes === "number" ? assessment.durationMinutes : 45;
  const questionOrder = shuffleDifferent(
    questions.map((question) => String(question.id)),
    attempt.questionOrder,
  );
  const previousOptionOrders =
    attempt.optionOrders && typeof attempt.optionOrders === "object"
      ? attempt.optionOrders as Record<string, unknown>
      : {};
  const optionOrders = Object.fromEntries(
    questions.map((question) => [
      String(question.id),
      shuffleDifferent(
        question.options.map((_, index) => index),
        previousOptionOrders[String(question.id)],
      ),
    ]),
  );
  const attemptCount = await attempts.countDocuments({
    schoolId: session.user.schoolId,
    assessmentId: attempt.assessmentId,
    studentId: attempt.studentId,
  });
  await attempts.createIndex(
    { schoolId: 1, assessmentId: 1, studentId: 1 },
    {
      unique: true,
      partialFilterExpression: { status: "in_progress" },
      name: "one_in_progress_attempt_per_student_assessment",
    },
  );
  const now = new Date();
  const marker = await attempts.updateOne(
    {
      _id: attempt._id,
      schoolId: session.user.schoolId,
      status: { $in: ["interrupted", "expired", "completed", "closed"] },
      restartIssuedAt: { $exists: false },
    },
    { $set: { restartIssuedAt: now, updatedAt: now } },
  );
  if (!marker.matchedCount) {
    return { error: "This student attempt has already changed. Refresh and try again." };
  }

  try {
    await attempts.insertOne({
      schoolId: session.user.schoolId,
      assessmentId: attempt.assessmentId,
      assessmentTitle: String(assessment.title),
      studentId: attempt.studentId,
      studentRollNumber: attempt.studentRollNumber,
      attemptNumber: attemptCount + 1,
      status: "in_progress",
      startedAt: now,
      updatedAt: now,
      remainingSeconds: durationMinutes * 60,
      questionIndex: 0,
      answers: {},
      showAnswers: assessment.showAnswers === true,
      questionOrder,
      optionOrders,
      location: attempt.location ?? null,
      teacherRestartedAt: now,
      createdAt: now,
    });
  } catch (error) {
    await attempts.updateOne(
      { _id: attempt._id, restartIssuedAt: now },
      { $unset: { restartIssuedAt: "" } },
    );
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return { error: "This student already has an active attempt." };
    }
    throw error;
  }
  return { error: null };
}

export async function suspendTeacherAssessmentAttempt(input: unknown) {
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
  const attempts = database.collection("teacher_assessment_attempts");
  const attempt = await attempts.findOne({
    _id: new ObjectId(parsed.data.attemptId),
    schoolId: session.user.schoolId,
    status: "in_progress",
  });
  if (!attempt) {
    return { error: "This student does not have an active attempt." };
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
    return { error: "You cannot suspend an assessment outside your assignment." };
  }

  const questions = await database.collection<{
    id: string;
    correctOption?: number;
  }>("teacher_mcqs").find(
    { schoolId: session.user.schoolId, assessmentId: attempt.assessmentId },
    { projection: { id: 1, correctOption: 1 } },
  ).toArray();
  const score = calculateAssessmentScore(
    questions,
    attempt.answers,
    typeof assessment?.marksPerQuestion === "number"
      ? assessment.marksPerQuestion
      : 1,
    typeof attempt.subjectiveMarks === "number" ? attempt.subjectiveMarks : 0,
    typeof assessment?.subjectiveMaximumMarks === "number"
      ? assessment.subjectiveMaximumMarks
      : 0,
  );
  const now = new Date();
  const startedAt = attempt.startedAt instanceof Date
    ? attempt.startedAt
    : new Date(String(attempt.startedAt ?? now.toISOString()));
  const configuredSeconds =
    (typeof assessment?.durationMinutes === "number" ? assessment.durationMinutes : 45) * 60;
  const storedRemainingSeconds =
    typeof attempt.remainingSeconds === "number"
      ? attempt.remainingSeconds
      : configuredSeconds;
  const remainingSeconds = Math.max(
    0,
    storedRemainingSeconds - Math.floor((now.getTime() - startedAt.getTime()) / 1000),
  );
  const result = await attempts.updateOne(
    { _id: attempt._id, schoolId: session.user.schoolId, status: "in_progress" },
    {
      $set: {
        status: remainingSeconds > 0 ? "interrupted" : "expired",
        endReason: remainingSeconds > 0 ? "teacher-suspended" : "time-ended",
        remainingSeconds,
        score: score.score,
        totalQuestions: score.totalQuestions,
        totalMarks: score.totalMarks,
        percentage: score.percentage,
        endedAt: now,
        updatedAt: now,
      },
    },
  );
  return result.matchedCount
    ? { error: null }
    : { error: "This student attempt has already changed. Refresh and try again." };
}
