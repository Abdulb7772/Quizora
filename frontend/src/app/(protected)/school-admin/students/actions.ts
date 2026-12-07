"use server";

import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";
import { getSchoolLogoUrl } from "@/lib/server/school-branding";
import {
  decryptStudentPassword,
  encryptStudentPassword,
} from "@/lib/server/student-password-crypto";

const studentSchema = z.object({
  accountId: z.string().trim().optional(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  classId: z.string().trim().min(1).max(80),
  subjects: z.array(z.string().trim().min(1).max(60)).min(1).max(40)
    .refine((subjects) => new Set(subjects).size === subjects.length, {
      message: "Choose each subject only once.",
    }),
  password: z.string().min(8).max(128).optional(),
  profileImageUrl: z.string().url().optional(),
});

type SaveStudentAccountResult = {
  error: string | null;
  id: string | null;
  rollNumber: string | null;
};

export async function saveStudentAccount(
  input: unknown,
): Promise<SaveStudentAccountResult> {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", id: null, rollNumber: null };
  }

  const parsed = studentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid student details.",
      id: null,
      rollNumber: null,
    };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student accounts cannot be saved without a database.", id: null, rollNumber: null };
  }
  if (!parsed.data.accountId && !parsed.data.password) {
    return { error: "A password is required for a new student.", id: null, rollNumber: null };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const classes = await new SchoolAdminModel(database).list(
    "classes",
    session.user.schoolId,
  );
  const studentClass = classes.find((classGroup) => classGroup.id === parsed.data.classId);
  if (!studentClass) {
    return { error: "Choose a class belonging to your school.", id: null, rollNumber: null };
  }
  if (
    !Array.isArray(studentClass.subjects) ||
    parsed.data.subjects.some((subject) => !studentClass.subjects.includes(subject))
  ) {
    return { error: "Choose subjects assigned to this student's class.", id: null, rollNumber: null };
  }

  const existingRoll = await accounts.findByEmail(parsed.data.email);
  if (existingRoll && existingRoll._id.toString() !== parsed.data.accountId) {
    return { error: "That email is already in use.", id: null, rollNumber: null };
  }
  let existingStudent: Awaited<ReturnType<AccountModel["findById"]>> = null;
  if (parsed.data.accountId) {
    existingStudent = await accounts.findById(parsed.data.accountId);
    if (
      !existingStudent ||
      existingStudent.role !== "student" ||
      existingStudent.schoolId !== session.user.schoolId ||
      !existingStudent.isActive
    ) {
      return { error: "Student not found in your school.", id: null, rollNumber: null };
    }
  }

  let rollNumber = existingStudent && existingStudent.classId === studentClass.id
    ? existingStudent.rollNumber
    : undefined;
  if (!rollNumber) {
    try {
      rollNumber = await accounts.allocateStudentRollNumber(
        session.user.schoolId,
        studentClass.name,
        studentClass.section,
      );
    } catch (error) {
      if (error instanceof Error && error.message === "This class has reached its roll number limit.") {
        return { error: error.message, id: null, rollNumber: null };
      }
      throw error;
    }
  }

  if (
    parsed.data.profileImageUrl &&
    !isUploadedStudentPhoto(parsed.data.profileImageUrl, session.user.schoolId)
  ) {
    return {
      error: "Choose a photo uploaded to this school's Cloudinary folder.",
      id: null,
      rollNumber: null,
    };
  }
  const passwordHash = parsed.data.password
    ? await hash(parsed.data.password, 12)
    : undefined;
  const encryptedPassword = parsed.data.password
    ? encryptStudentPassword(parsed.data.password)
    : undefined;

  if (parsed.data.accountId) {
    const updated = await accounts.updateStudentForSchool(
      parsed.data.accountId,
      session.user.schoolId,
      {
        name: parsed.data.name,
        email: parsed.data.email,
        rollNumber,
        classId: parsed.data.classId,
        subjects: parsed.data.subjects,
        ...(passwordHash ? { passwordHash } : {}),
        ...(encryptedPassword ? { encryptedPassword } : {}),
        ...(parsed.data.profileImageUrl
          ? { profileImageUrl: parsed.data.profileImageUrl }
          : {}),
      },
    );
    if (!updated) {
      return { error: "Student not found in your school.", id: null, rollNumber: null };
    }
    await writeActivity(session.user, {
      action: "student_updated",
      description: `Updated student ${parsed.data.name}`,
    });
    return { error: null, id: parsed.data.accountId, rollNumber };
  }

  const result = await accounts.create({
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    passwordHash: passwordHash!,
    ...(encryptedPassword ? { encryptedPassword } : {}),
    role: "student",
    schoolId: session.user.schoolId,
    rollNumber,
    classId: parsed.data.classId,
    subjects: parsed.data.subjects,
    isActive: true,
    isVerified: true,
    ...(parsed.data.profileImageUrl
      ? { profileImageUrl: parsed.data.profileImageUrl }
      : {}),
  });

  await writeActivity(session.user, {
    action: "student_created",
    description: `Added student ${parsed.data.name}`,
  });
  return { error: null, id: result._id.toString(), rollNumber };
}

export async function resetAllSchoolStudentPasswords() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", credentials: [], failedCount: 0 };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: "Student passwords cannot be reset without a database.",
      credentials: [],
      failedCount: 0,
    };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const students = await accounts.listBySchoolId(session.user.schoolId, "student");
  const activeStudents = students.filter((student) => student.isActive);
  const credentials: Array<{ name: string; email: string; rollNumber: string; password: string }> = [];
  let failedCount = 0;

  for (const student of activeStudents) {
    const password = randomBytes(18).toString("base64url");
    const passwordHash = await hash(password, 12);
    const encryptedPassword = encryptStudentPassword(password);
    try {
      const updated = await accounts.updateStudentPasswordForSchool(
        student._id.toString(),
        session.user.schoolId,
        passwordHash,
        encryptedPassword,
      );
      if (!updated) {
        failedCount += 1;
        continue;
      }
      credentials.push({
        name: student.name,
        email: student.email,
        rollNumber: student.rollNumber ?? "",
        password,
      });
    } catch (error) {
      console.error(`Password reset failed for student ${student._id.toString()}:`, error);
      failedCount += 1;
    }
  }

  if (credentials.length) {
    await writeActivity(session.user, {
      action: "student_passwords_reset",
      description: `Reset passwords for ${credentials.length} student${credentials.length === 1 ? "" : "s"}`,
    });
  }
  return {
    error: failedCount
      ? `Passwords were reset for ${credentials.length} students; ${failedCount} could not be updated.`
      : credentials.length
        ? null
        : "There are no active student accounts to reset.",
    credentials,
    failedCount,
  };
}

export async function loadSchoolAdminStudents() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", students: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student accounts are unavailable without a database.", students: [] };
  }
  const students = await new AccountModel(await getDatabase()).listStudentCredentialsBySchoolId(
    session.user.schoolId,
  );
  return {
    error: null,
    students: students.filter((student) => student.isActive).map((student) => ({
      id: student._id.toString(),
      name: student.name,
      email: student.email,
      rollNumber: student.rollNumber ?? "",
      classId: student.classId ?? "",
      subjects: student.subjects ?? [],
      portalPassword: student.encryptedPassword
        ? decryptStudentPassword(student.encryptedPassword)
        : "",
      profileImageUrl: student.profileImageUrl ?? null,
    })),
  };
}

export async function deleteSchoolStudent(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }
  const parsed = z.object({ accountId: z.string().trim().regex(/^[a-f\d]{24}$/i) }).safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid student account." };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student accounts cannot be deleted without a database." };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const student = await accounts.findById(parsed.data.accountId);
  if (
    !student ||
    student.role !== "student" ||
    student.schoolId !== session.user.schoolId ||
    !student.isActive
  ) {
    return { error: "Student not found in your school." };
  }

  const deactivated = await accounts.deactivateStudentForSchool(
    parsed.data.accountId,
    session.user.schoolId,
  );
  if (!deactivated) {
    return { error: "Student could not be deleted." };
  }
  await writeActivity(session.user, {
    action: "student_deleted",
    description: `Removed student ${student.name}`,
  });
  return { error: null };
}

function isUploadedStudentPhoto(url: string, schoolId: string) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return false;
  const schoolFolder = schoolId.replace(/[^a-zA-Z0-9_-]/g, "-");
  try {
    const parsedUrl = new URL(url);
    return (
      parsedUrl.protocol === "https:" &&
      parsedUrl.hostname === "res.cloudinary.com" &&
      parsedUrl.pathname.startsWith(`/${cloudName}/image/upload/`) &&
      parsedUrl.pathname.includes(`/quizora/students/${schoolFolder}/`)
    );
  } catch {
    return false;
  }
}

export async function uploadStudentPhoto(file: File) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", secureUrl: null };
  }
  if (!(file instanceof File) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    return { error: "Student photo must be 5 MB or smaller.", secureUrl: null };
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { error: "Student photo must be a PNG, JPG, or WebP image.", secureUrl: null };
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    return { error: "Cloudinary is not configured.", secureUrl: null };
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  const buffer = Buffer.from(await file.arrayBuffer());
  const schoolFolder = session.user.schoolId.replace(/[^a-zA-Z0-9_-]/g, "-");
  return new Promise<{ error: string | null; secureUrl: string | null }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `quizora/students/${schoolFolder}`,
        resource_type: "image",
        format: "png",
        transformation: [
          { width: 700, height: 900, crop: "fill", gravity: "auto", quality: "auto" },
        ],
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new Error("Cloudinary could not store the student photo."));
          return;
        }
        resolve({ error: null, secureUrl: result.secure_url });
      },
    );
    stream.end(buffer);
  });
}

export async function getSchoolRollSlipDetails(studentId: string) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", school: null, studentImageDataUrl: null };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: "Roll-slip details are unavailable without a database.",
      school: null,
      studentImageDataUrl: null,
    };
  }
  const account = await new AccountModel(await getDatabase()).findById(studentId);
  if (
    !account ||
    account.role !== "student" ||
    account.schoolId !== session.user.schoolId
  ) {
    return { error: "Student not found in your school.", school: null, studentImageDataUrl: null };
  }

  const school = await new SchoolModel(await getDatabase()).findByCode(
    session.user.schoolId,
  );
  if (!school) {
    return { error: "Your school profile could not be found.", school: null, studentImageDataUrl: null };
  }

  let logoDataUrl: string | null = null;
  if (school.logoUrl) {
    try {
      const response = await fetch(getSchoolLogoUrl(school) ?? school.logoUrl, {
        cache: "no-store",
      });
      if (response.ok) {
        const contentType = response.headers.get("content-type") ?? "image/png";
        const buffer = Buffer.from(await response.arrayBuffer());
        logoDataUrl = `data:${contentType};base64,${buffer.toString("base64")}`;
      }
    } catch {
      logoDataUrl = null;
    }
  }

  let studentImageDataUrl: string | null = null;
  if (account.profileImageUrl && isUploadedStudentPhoto(account.profileImageUrl, session.user.schoolId)) {
    try {
      const photoUrl = new URL(account.profileImageUrl);
      photoUrl.pathname = photoUrl.pathname.replace(
        "/image/upload/",
        "/image/upload/c_fill,w_700,h_900,f_png/",
      );
      const response = await fetch(photoUrl, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Cloudinary returned ${response.status} for the student photo.`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      studentImageDataUrl = `data:image/png;base64,${buffer.toString("base64")}`;
    } catch (error) {
      console.error("Student photo could not be loaded for the roll slip:", error);
    }
  }

  return {
    error: null,
    school: {
      name: school.name,
      contactPhone: school.contactPhone ?? "",
      contactEmail: school.contactEmail ?? "",
      logoDataUrl,
    },
    studentImageDataUrl,
  };
}
