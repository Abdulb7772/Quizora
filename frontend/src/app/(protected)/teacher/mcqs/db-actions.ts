"use server";

import { z } from "zod";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import {
  loadTeacherAssignment,
  teacherCanAccessAssessment,
} from "@/lib/server/teacher-scope";

const mcqSchema = z.object({
  id: z.string().min(1),
  assessmentId: z.string().min(1),
  question: z.string().trim().min(1).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).length(4),
  scenarioId: z.string().trim().min(1).max(100).optional(),
  scenarioText: z.string().trim().max(10000).optional(),
  scenarioImageUrl: z.string().url().optional(),
  correctOption: z.number().int().min(0).max(3).optional(),
}).superRefine((mcq, context) => {
  if (mcq.scenarioId && !mcq.scenarioText && !mcq.scenarioImageUrl) {
    context.addIssue({
      code: "custom",
      message: "Add scenario text or an image for scenario-based MCQs.",
      path: ["scenarioText"],
    });
  }
});

function isUploadedScenarioImage(
  value: string,
  schoolId: string,
  teacherId: string,
) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return false;
  const safeSegment = (part: string) => part.replace(/[^a-zA-Z0-9_-]/g, "-");
  const folder = [
    ...(process.env.CLOUDINARY_SCENARIO_FOLDER || "quizora/mcq-scenarios")
      .split("/")
      .filter(Boolean),
    safeSegment(schoolId),
    safeSegment(teacherId),
  ].map(safeSegment).join("/");

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      url.pathname.startsWith(`/${cloudName}/image/upload/`) &&
      url.pathname.includes(`/${folder}/`)
    );
  } catch {
    return false;
  }
}

export async function saveTeacherMcqs(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const schoolId = session.user.schoolId;

  const parsed = z.object({
    mcqs: z.array(mcqSchema).min(1),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid MCQ data." };
  }
  if (
    parsed.data.mcqs.some(
      (mcq) =>
        mcq.scenarioImageUrl &&
        !isUploadedScenarioImage(
          mcq.scenarioImageUrl,
          schoolId,
          session.user.id,
        ),
    )
  ) {
    return { error: "Scenario images must be uploaded to your school's Cloudinary folder." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "MCQs cannot be saved without a database." };
  }

  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assignment) {
    return { error: "Your class and subject assignment could not be found." };
  }
  const assessmentIds = [...new Set(parsed.data.mcqs.map((mcq) => mcq.assessmentId))];
  const ownedAssessments = await database.collection("teacher_assessments").find(
    {
      id: { $in: assessmentIds },
      schoolId,
      teacherId: session.user.id,
      classId: { $in: assignment.classAssignments.map((item) => item.classId) },
      subject: { $in: [...new Set(assignment.classAssignments.flatMap((item) => item.subjects))] },
    },
    { projection: { id: 1, classId: 1, subject: 1 } },
  ).toArray();
  if (
    ownedAssessments.length !== assessmentIds.length ||
    ownedAssessments.some((assessment) => !teacherCanAccessAssessment(assignment, assessment))
  ) {
    return { error: "One or more selected assessments are outside your assignment." };
  }

  const collection = database.collection("teacher_mcqs");
  const now = new Date();
  await collection.bulkWrite(
    parsed.data.mcqs.map((mcq) => ({
      updateOne: {
        filter: {
          id: mcq.id,
          assessmentId: mcq.assessmentId,
          schoolId: session.user.schoolId,
          teacherId: session.user.id,
        },
        update: {
          $set: {
            ...mcq,
            schoolId: session.user.schoolId,
            teacherId: session.user.id,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
          $unset: {
            marks: "",
            ...(!mcq.scenarioId
              ? {
                  scenarioId: "",
                  scenarioText: "",
                  scenarioImageUrl: "",
                }
              : {}),
            ...(mcq.scenarioId && !mcq.scenarioText ? { scenarioText: "" } : {}),
            ...(mcq.scenarioId && !mcq.scenarioImageUrl
              ? { scenarioImageUrl: "" }
              : {}),
          },
        },
        upsert: true,
      },
    })),
  );
  return { error: null };
}

export async function deleteTeacherMcq(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({ id: z.string().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid MCQ." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "MCQs cannot be deleted without a database." };
  }

  const database = await getDatabase();
  const mcq = await database.collection("teacher_mcqs").findOne({
    id: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  const assessment = mcq
    ? await database.collection("teacher_assessments").findOne({
        id: mcq.assessmentId,
        schoolId: session.user.schoolId,
        teacherId: session.user.id,
      })
    : null;
  if (!teacherCanAccessAssessment(assignment, assessment)) {
    return { error: "MCQ not found in your assigned assessments." };
  }
  await database.collection("teacher_mcqs").deleteOne({
    id: parsed.data.id,
    schoolId: session.user.schoolId,
    teacherId: session.user.id,
  });
  return { error: null };
}

export async function loadTeacherMcqs() {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized.", mcqs: [] };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "MCQs are unavailable without a database.", mcqs: [] };
  }

  const database = await getDatabase();
  const assignment = await loadTeacherAssignment(
    database,
    session.user.id,
    session.user.schoolId,
  );
  if (!assignment) {
    return { error: "Your class and subject assignment could not be found.", mcqs: [] };
  }
  const queriedAssessments = await database.collection("teacher_assessments").find(
    {
      schoolId: session.user.schoolId,
      teacherId: session.user.id,
      classId: { $in: assignment.classAssignments.map((item) => item.classId) },
      subject: { $in: [...new Set(assignment.classAssignments.flatMap((item) => item.subjects))] },
    },
    { projection: { id: 1 } },
  ).toArray();
  const assessments = queriedAssessments.filter((assessment) =>
    teacherCanAccessAssessment(assignment, assessment),
  );
  const assessmentIds = assessments.map((assessment) => String(assessment.id));
  const mcqs = await database.collection("teacher_mcqs").find(
    {
      schoolId: session.user.schoolId,
      teacherId: session.user.id,
      assessmentId: { $in: assessmentIds },
    },
  ).sort({ createdAt: 1 }).toArray();

  return {
    error: null,
    mcqs: mcqs.map((mcq) => ({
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
      correctOption:
        typeof mcq.correctOption === "number" ? mcq.correctOption : undefined,
    })),
  };
}
