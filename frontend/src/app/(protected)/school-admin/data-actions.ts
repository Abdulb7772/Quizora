"use server";

import { z } from "zod";

import { SchoolAdminModel, type SchoolAdminEntity } from "@backend/models/school-admin.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

const entitySchema = z.enum([
  "students",
  "classes",
  "subjects",
  "devices",
  "tests",
  "datesheets",
  "terms",
  "scores",
]);

const classSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(60),
  section: z.string().trim().min(1).max(10),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1).max(40),
});

const datesheetSchema = z.object({
  id: z.string().trim().min(1).max(100),
  termId: z.string().trim().min(1).max(100),
  classId: z.string().trim().min(1).max(100),
  date: z.string().date(),
  subject: z.string().trim().min(1).max(80),
  startTime: z.string().max(20),
  endTime: z.string().max(20),
});

const termSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(2).max(80),
  startDate: z.string().date(),
  endDate: z.string().date(),
  active: z.boolean(),
});

function stripMongoId(record: Record<string, unknown>) {
  const { _id, ...safeRecord } = record;
  return safeRecord;
}

export async function loadSchoolAdminRecords(input: unknown) {
  const session = await auth();
  if (
    session?.user.role !== "school_admin" &&
    session?.user.role !== "super_admin"
  ) {
    return { error: "Unauthorized.", records: [] };
  }
  const parsed = entitySchema.safeParse(
    input && typeof input === "object" && "entity" in input
      ? input.entity
      : input,
  );
  if (!parsed.success) {
    return { error: "Invalid school data request.", records: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "School records are unavailable without a database.", records: [] };
  }

  const model = new SchoolAdminModel(await getDatabase());
  const records =
    session.user.role === "super_admin"
      ? await model.listAll(parsed.data)
      : session.user.schoolId
        ? await model.list(parsed.data, session.user.schoolId)
        : [];
  return {
    error: null,
    records: records.map((record) =>
      stripMongoId({
        ...record,
        id: String(record.id ?? record._id),
      } as Record<string, unknown>),
    ),
  };
}

export async function saveSchoolAdminRecord(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "School records cannot be saved without a database." };
  }
  const parsed = z.object({
    entity: z.enum(["classes", "datesheets", "terms"]),
    record: z.record(z.string(), z.unknown()),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid school record." };
  }

  let record: { id: string } & Record<string, unknown>;
  if (parsed.data.entity === "classes") {
    const result = classSchema.safeParse(parsed.data.record);
    if (!result.success) {
      return { error: result.error.issues[0]?.message ?? "Invalid class." };
    }
    record = result.data;
  } else if (parsed.data.entity === "datesheets") {
    const result = datesheetSchema.safeParse(parsed.data.record);
    if (!result.success) {
      return { error: result.error.issues[0]?.message ?? "Invalid datesheet entry." };
    }
    const model = new SchoolAdminModel(await getDatabase());
    const classes = await model.list("classes", session.user.schoolId);
    const classGroup = classes.find((item) => item.id === result.data.classId);
    if (!classGroup || !Array.isArray(classGroup.subjects) || !classGroup.subjects.includes(result.data.subject)) {
      return { error: "Choose a subject from a class in your school." };
    }
    const terms = await model.list("terms", session.user.schoolId);
    if (!terms.some((term) => term.id === result.data.termId)) {
      return { error: "Choose a term from your school." };
    }
    record = result.data;
  } else {
    const result = termSchema.safeParse(parsed.data.record);
    if (!result.success) {
      return { error: result.error.issues[0]?.message ?? "Invalid term." };
    }
    if (result.data.endDate < result.data.startDate) {
      return { error: "Term end date must be on or after the start date." };
    }
    record = result.data;
  }

  await new SchoolAdminModel(await getDatabase()).save(
    parsed.data.entity as SchoolAdminEntity,
    session.user.schoolId,
    record,
  );
  return { error: null };
}

export async function deleteSchoolAdminRecord(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({
    entity: z.enum(["classes", "datesheets", "terms"]),
    id: z.string().trim().min(1).max(100),
  }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid school record." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "School records cannot be deleted without a database." };
  }

  const database = await getDatabase();
  if (parsed.data.entity === "classes") {
    const [studentCount, teacherCount, assessmentCount] = await Promise.all([
      database.collection("users").countDocuments({
        schoolId: session.user.schoolId,
        role: "student",
        classId: parsed.data.id,
      }),
      database.collection("users").countDocuments({
        schoolId: session.user.schoolId,
        role: "teacher",
        classId: parsed.data.id,
      }),
      database.collection("teacher_assessments").countDocuments({
        schoolId: session.user.schoolId,
        classId: parsed.data.id,
      }),
    ]);
    if (studentCount || teacherCount || assessmentCount) {
      return { error: "This class is assigned to users or assessments and cannot be deleted." };
    }
  }
  if (parsed.data.entity === "terms") {
    const linkedEntries = await database.collection("datesheets").countDocuments({
      schoolId: session.user.schoolId,
      termId: parsed.data.id,
    });
    if (linkedEntries) {
      return { error: "Delete this term's datesheet entries before deleting the term." };
    }
  }

  const deleted = await new SchoolAdminModel(database).delete(
    parsed.data.entity as SchoolAdminEntity,
    parsed.data.id,
    session.user.schoolId,
  );
  return deleted
    ? { error: null }
    : { error: "The school record was not found." };
}
