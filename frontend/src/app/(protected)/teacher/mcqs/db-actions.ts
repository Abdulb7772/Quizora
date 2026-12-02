"use server";

import { z } from "zod";

import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

const mcqSchema = z.object({
  id: z.string().min(1),
  assessmentId: z.string().min(1),
  question: z.string().trim().min(1).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).length(4),
  correctOption: z.number().int().min(0).max(3).optional(),
});

export async function saveTeacherMcqs(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = z.object({
    mcqs: z.array(mcqSchema).min(1),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid MCQ data." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: null };
  }

  const database = await getDatabase();
  const assessmentIds = [...new Set(parsed.data.mcqs.map((mcq) => mcq.assessmentId))];
  const ownedAssessments = await database.collection("teacher_assessments").find(
    {
      id: { $in: assessmentIds },
      schoolId: session.user.schoolId,
      teacherId: session.user.id,
    },
    { projection: { id: 1 } },
  ).toArray();
  if (ownedAssessments.length !== assessmentIds.length) {
    return { error: "One or more selected assessments could not be verified." };
  }

  const collection = database.collection("teacher_mcqs");
  const now = new Date();
  await collection.bulkWrite(
    parsed.data.mcqs.map((mcq) => ({
      updateOne: {
        filter: { id: mcq.id, assessmentId: mcq.assessmentId, schoolId: session.user.schoolId },
        update: {
          $set: {
            ...mcq,
            schoolId: session.user.schoolId,
            teacherId: session.user.id,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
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
    return { error: null };
  }

  const database = await getDatabase();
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
    return { error: null, mcqs: [] };
  }

  const database = await getDatabase();
  const mcqs = await database.collection("teacher_mcqs").find(
    { schoolId: session.user.schoolId, teacherId: session.user.id },
  ).sort({ createdAt: 1 }).toArray();

  return {
    error: null,
    mcqs: mcqs.map((mcq) => ({
      id: String(mcq.id),
      assessmentId: String(mcq.assessmentId),
      question: String(mcq.question),
      options: Array.isArray(mcq.options) ? mcq.options.map(String) : [],
      correctOption:
        typeof mcq.correctOption === "number" ? mcq.correctOption : undefined,
    })),
  };
}
