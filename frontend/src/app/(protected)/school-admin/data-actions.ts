"use server";

import { z } from "zod";

import { SchoolAdminModel, type SchoolAdminEntity } from "@backend/models/school-admin.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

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
  const safeRecord = { ...record };
  delete safeRecord._id;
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

  const model = new SchoolAdminModel(await getDatabase());
  const existingRecords = await model.list(parsed.data.entity, session.user.schoolId);
  if (parsed.data.entity === "classes") {
    if (
      existingRecords.some(
        (item) =>
          item.id !== record.id &&
          typeof item.name === "string" &&
          typeof item.section === "string" &&
          item.name.toLowerCase() === String(record.name).toLowerCase() &&
          item.section.toLowerCase() === String(record.section).toLowerCase(),
      )
    ) {
      return { error: "That class and section already exists." };
    }
    const savedClass = existingRecords.find((item) => item.id === record.id);
    if (savedClass && Array.isArray(savedClass.subjects)) {
      const currentSubjects = Array.isArray(record.subjects)
        ? record.subjects.map(String)
        : [];
      const removedSubjects = savedClass.subjects
        .map(String)
        .filter((subject) => !currentSubjects.includes(subject));
      if (removedSubjects.length) {
        const database = await getDatabase();
        const [assignedTeacher, assignedStudent, relatedAssessment] = await Promise.all([
          database.collection("users").findOne({
            schoolId: session.user.schoolId,
            role: "teacher",
            classId: record.id,
            subjects: { $in: removedSubjects },
          }),
          database.collection("users").findOne({
            schoolId: session.user.schoolId,
            role: "student",
            classId: record.id,
            subjects: { $in: removedSubjects },
          }),
          database.collection("teacher_assessments").findOne({
            schoolId: session.user.schoolId,
            classId: record.id,
            subject: { $in: removedSubjects },
          }),
        ]);
        if (assignedTeacher || assignedStudent || relatedAssessment) {
          return {
            error: "Move teachers, students, and assessments off removed subjects before updating this class.",
          };
        }
      }
    }
  } else if (parsed.data.entity === "datesheets") {
    if (
      existingRecords.some(
        (item) =>
          item.id !== record.id &&
          item.termId === record.termId &&
          item.classId === record.classId &&
          typeof item.subject === "string" &&
          item.subject.toLowerCase() === String(record.subject).toLowerCase(),
      )
    ) {
      return { error: "A subject can only appear once in a class datesheet." };
    }
  } else if (
    existingRecords.some(
      (item) =>
        item.id !== record.id &&
        typeof item.name === "string" &&
        item.name.toLowerCase() === String(record.name).toLowerCase(),
    )
  ) {
    return { error: "A term with this name already exists." };
  }
  const existing = existingRecords.some((item) => item.id === record.id);
  await model.save(
    parsed.data.entity as SchoolAdminEntity,
    session.user.schoolId,
    record,
  );
  await writeActivity(session.user, {
    action: existing ? `${parsed.data.entity}_updated` : `${parsed.data.entity}_created`,
    description: `${existing ? "Updated" : "Added"} ${parsed.data.entity.slice(0, -1)} ${String(record.name ?? record.subject ?? "")}`.trim(),
  });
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
  if (deleted) {
    await writeActivity(session.user, {
      action: `${parsed.data.entity}_deleted`,
      description: `Deleted a ${parsed.data.entity.slice(0, -1)} record`,
    });
  }
  return deleted
    ? { error: null }
    : { error: "The school record was not found." };
}
