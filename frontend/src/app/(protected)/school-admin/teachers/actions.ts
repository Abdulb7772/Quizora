"use server";

import { hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const teacherAccountSchema = z.object({
  accountId: z.string().trim().regex(/^[a-f\d]{24}$/i).optional(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128).optional(),
  classId: z.string().trim().min(1).max(80),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1).max(40),
});

export async function saveTeacherAccount(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", id: null };
  }

  const parsed = teacherAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid teacher details.",
      id: null,
    };
  }

  if (!parsed.data.accountId && !parsed.data.password) {
    return { error: "A password is required for a new teacher.", id: null };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Teacher accounts cannot be saved without a database.", id: null };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const classes = await new SchoolAdminModel(database).list(
    "classes",
    session.user.schoolId,
  );
  const teacherClass = classes.find((item) => item.id === parsed.data.classId);
  if (
    !teacherClass ||
    !Array.isArray(teacherClass.subjects) ||
    parsed.data.subjects.some((subject) => !teacherClass.subjects.includes(subject))
  ) {
    return { error: "Choose subjects assigned to a class in your school.", id: null };
  }
  const conflictingTeacher = await database.collection("users").findOne({
    schoolId: session.user.schoolId,
    role: "teacher",
    classId: parsed.data.classId,
    subjects: { $in: parsed.data.subjects },
    ...(parsed.data.accountId
      ? { _id: { $ne: new ObjectId(parsed.data.accountId) } }
      : {}),
  });
  if (conflictingTeacher) {
    return { error: "One of these class subjects is already assigned to another teacher.", id: null };
  }

  const existingAccount = await accounts.findByEmail(parsed.data.email);
  if (
    existingAccount &&
    existingAccount._id.toString() !== parsed.data.accountId
  ) {
    return { error: "That email is already in use.", id: null };
  }

  if (parsed.data.accountId) {
    const updatedAccount = await accounts.updateManagedAccount(
      parsed.data.accountId,
      {
        name: parsed.data.name,
        email: parsed.data.email,
        role: "teacher",
        schoolId: session.user.schoolId,
        classId: parsed.data.classId,
        subjects: parsed.data.subjects,
        ...(parsed.data.password
          ? { passwordHash: await hash(parsed.data.password, 12) }
          : {}),
      },
      session.user.schoolId,
      "teacher",
    );

    if (!updatedAccount) {
      return { error: "The teacher account could not be updated.", id: null };
    }
    await writeActivity(session.user, {
      action: "teacher_updated",
      description: `Updated teacher ${parsed.data.name} assignment`,
    });
    return { error: null, id: updatedAccount._id.toString() };
  }

  const account = await accounts.create({
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    passwordHash: await hash(parsed.data.password!, 12),
    role: "teacher",
    schoolId: session.user.schoolId,
    classId: parsed.data.classId,
    subjects: parsed.data.subjects,
    isActive: true,
    isVerified: true,
  });

  await writeActivity(session.user, {
    action: "teacher_created",
    description: `Added teacher ${parsed.data.name}`,
  });
  return { error: null, id: account._id.toString() };
}

export async function loadSchoolAdminTeachers() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", teachers: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Teacher accounts are unavailable without a database.", teachers: [] };
  }
  const teachers = await new AccountModel(await getDatabase()).listBySchoolId(
    session.user.schoolId,
    "teacher",
  );
  return {
    error: null,
    teachers: teachers.map((teacher) => ({
      id: teacher._id.toString(),
      accountId: teacher._id.toString(),
      name: teacher.name,
      email: teacher.email,
      classId: teacher.classId ?? "",
      subjects: teacher.subjects ?? [],
    })),
  };
}

export async function deleteSchoolTeacher(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({ accountId: z.string().trim().min(1) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid teacher account." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Teacher accounts cannot be deleted without a database." };
  }
  const database = await getDatabase();
  const assessmentCount = await database.collection("teacher_assessments").countDocuments({
    schoolId: session.user.schoolId,
    teacherId: parsed.data.accountId,
  });
  if (assessmentCount) {
    return { error: "This teacher owns assessments and cannot be deleted." };
  }
  const deleted = await new AccountModel(database).deleteForSchool(
    parsed.data.accountId,
    session.user.schoolId,
    "teacher",
  );
  if (!deleted) {
    return { error: "Teacher not found in your school." };
  }
  await writeActivity(session.user, {
    action: "teacher_deleted",
    description: "Deleted a teacher account",
  });
  return { error: null };
}
