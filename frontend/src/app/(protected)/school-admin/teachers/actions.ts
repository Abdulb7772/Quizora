"use server";

import { hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel, type StoredAccount } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const teacherAssignmentSchema = z.object({
  classId: z.string().trim().min(1).max(80),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1).max(40),
  isClassTeacher: z.boolean().default(false),
});

const teacherAccountSchema = z.object({
  accountId: z.string().trim().regex(/^[a-f\d]{24}$/i).optional(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128).optional(),
  classAssignments: z.array(teacherAssignmentSchema).min(1).max(30),
});

function isDuplicateClassTeacherError(error: unknown) {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== 11000 ||
    !("keyPattern" in error)
  ) {
    return false;
  }
  const keyPattern = error.keyPattern;
  return (
    typeof keyPattern === "object" &&
    keyPattern !== null &&
    "schoolId" in keyPattern &&
    ("classId" in keyPattern || "classTeacherClassIds" in keyPattern)
  );
}

function getAssignments(account: {
  classAssignments?: Array<{
    classId: string;
    subjects: string[];
    isClassTeacher?: boolean;
  }>;
  classId?: string;
  subjects?: string[];
  isClassTeacher?: boolean;
}) {
  if (Array.isArray(account.classAssignments) && account.classAssignments.length) {
    return account.classAssignments.map((assignment) => ({
      ...assignment,
      isClassTeacher: assignment.isClassTeacher ?? false,
    }));
  }
  return account.classId && account.subjects?.length
    ? [{
        classId: account.classId,
        subjects: account.subjects,
        isClassTeacher: account.isClassTeacher ?? false,
      }]
    : [];
}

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
  const users = database.collection<StoredAccount>("users");
  await users.createIndex(
    { schoolId: 1, classTeacherClassIds: 1 },
    {
      unique: true,
      name: "one_class_teacher_per_school_class_assignment",
      partialFilterExpression: { role: "teacher", classTeacherClassIds: { $exists: true } },
    },
  );
  const classes = await new SchoolAdminModel(database).list(
    "classes",
    session.user.schoolId,
  );
  const seenClassIds = new Set<string>();
  for (const assignment of parsed.data.classAssignments) {
    if (seenClassIds.has(assignment.classId)) {
      return { error: "Choose each class only once.", id: null };
    }
    seenClassIds.add(assignment.classId);
    const teacherClass = classes.find((item) => item.id === assignment.classId);
    if (
      !teacherClass ||
      !Array.isArray(teacherClass.subjects) ||
      assignment.subjects.some((subject) => !teacherClass.subjects.includes(subject))
    ) {
      return { error: "Choose subjects assigned to each selected class.", id: null };
    }
  }
  const otherTeachers = await users.find({
    schoolId: session.user.schoolId,
    role: "teacher",
    ...(parsed.data.accountId
      ? { _id: { $ne: new ObjectId(parsed.data.accountId) } }
      : {}),
  }).toArray();
  for (const assignment of parsed.data.classAssignments) {
    for (const teacher of otherTeachers) {
      const currentAssignments = getAssignments(teacher);
      const currentClass = currentAssignments.find(
        (current) => current.classId === assignment.classId,
      );
      if (!currentClass) continue;
      if (
        assignment.isClassTeacher &&
        currentClass.isClassTeacher
      ) {
        return {
          error: "This class already has a class teacher. Edit that teacher's assignment first.",
          id: null,
        };
      }
      if (
        currentClass.subjects.some((subject) =>
          assignment.subjects.some(
            (selectedSubject) =>
              selectedSubject.toLowerCase() === subject.toLowerCase(),
          ),
        )
      ) {
        return {
          error: "One of these class subjects is already assigned to another teacher.",
          id: null,
        };
      }
    }
  }

  const existingAccount = await accounts.findByEmail(parsed.data.email);
  if (
    existingAccount &&
    existingAccount._id.toString() !== parsed.data.accountId
  ) {
    return { error: "That email is already in use.", id: null };
  }

  if (parsed.data.accountId) {
    const primaryAssignment = parsed.data.classAssignments[0];
    let updatedAccount: StoredAccount | null;
    try {
      updatedAccount = await accounts.updateManagedAccount(
        parsed.data.accountId,
        {
          name: parsed.data.name,
          email: parsed.data.email,
          role: "teacher",
          schoolId: session.user.schoolId,
          classId: primaryAssignment.classId,
          subjects: primaryAssignment.subjects,
          classAssignments: parsed.data.classAssignments,
          ...(parsed.data.classAssignments.some((assignment) => assignment.isClassTeacher)
            ? {
                classTeacherClassIds: parsed.data.classAssignments
                  .filter((assignment) => assignment.isClassTeacher)
                  .map((assignment) => assignment.classId),
              }
            : {}),
          ...(parsed.data.password
            ? { passwordHash: await hash(parsed.data.password, 12) }
            : {}),
        },
        session.user.schoolId,
        "teacher",
      );
    } catch (error) {
      if (
        isDuplicateClassTeacherError(error) &&
        parsed.data.classAssignments.some((assignment) => assignment.isClassTeacher)
      ) {
        return {
          error: "This class already has a class teacher. Edit that teacher's assignment first.",
          id: null,
        };
      }
      throw error;
    }

    if (!updatedAccount) {
      return { error: "The teacher account could not be updated.", id: null };
    }
    await writeActivity(session.user, {
      action: "teacher_updated",
      description: `Updated teacher ${parsed.data.name} assignment`,
    });
    return {
      error: null,
      id: updatedAccount._id.toString(),
      isClassTeacher: updatedAccount.isClassTeacher ?? false,
    };
  }

  let account: StoredAccount;
  const primaryAssignment = parsed.data.classAssignments[0];
  try {
    account = await accounts.create({
      email: parsed.data.email.toLowerCase(),
      name: parsed.data.name,
      passwordHash: await hash(parsed.data.password!, 12),
      role: "teacher",
      schoolId: session.user.schoolId,
      classId: primaryAssignment.classId,
      subjects: primaryAssignment.subjects,
      classAssignments: parsed.data.classAssignments,
      ...(parsed.data.classAssignments.some((assignment) => assignment.isClassTeacher)
        ? {
            classTeacherClassIds: parsed.data.classAssignments
              .filter((assignment) => assignment.isClassTeacher)
              .map((assignment) => assignment.classId),
          }
        : {}),
      isActive: true,
      isVerified: true,
    });
  } catch (error) {
    if (
      isDuplicateClassTeacherError(error) &&
      parsed.data.classAssignments.some((assignment) => assignment.isClassTeacher)
    ) {
      return {
        error: "This class already has a class teacher. Edit that teacher's assignment first.",
        id: null,
      };
    }
    throw error;
  }

  await writeActivity(session.user, {
    action: "teacher_created",
    description: `Added teacher ${parsed.data.name}`,
  });
  return {
    error: null,
    id: account._id.toString(),
    isClassTeacher: account.isClassTeacher ?? false,
  };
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
      classAssignments: getAssignments(teacher),
      classId: getAssignments(teacher)[0]?.classId ?? "",
      subjects: getAssignments(teacher)[0]?.subjects ?? [],
      isClassTeacher: getAssignments(teacher)[0]?.isClassTeacher ?? false,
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
