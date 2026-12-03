"use server";

import { hash } from "bcryptjs";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { SchoolAdminModel } from "@backend/models/school-admin.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const studentSchema = z.object({
  accountId: z.string().trim().optional(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  rollNumber: z.string().trim().min(1).max(30),
  classId: z.string().trim().min(1).max(80),
  password: z.string().min(8).max(128).optional(),
  profileImageUrl: z.string().url().optional(),
});

export async function saveStudentAccount(input: unknown) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized." };
  }

  const parsed = studentSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid student details." };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student accounts cannot be saved without a database.", id: null };
  }
  if (!parsed.data.accountId && !parsed.data.password) {
    return { error: "A password is required for a new student.", id: null };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const classes = await new SchoolAdminModel(database).list(
    "classes",
    session.user.schoolId,
  );
  if (!classes.some((classGroup) => classGroup.id === parsed.data.classId)) {
    return { error: "Choose a class belonging to your school.", id: null };
  }

  const existingRoll = await accounts.findByEmail(parsed.data.email);
  if (existingRoll && existingRoll._id.toString() !== parsed.data.accountId) {
    return { error: "That email is already in use.", id: null };
  }
  const duplicateRollNumber = await accounts.findStudentBySchoolRollNumber(
    session.user.schoolId,
    parsed.data.rollNumber,
    parsed.data.accountId,
  );
  if (duplicateRollNumber) {
    return { error: "That roll number is already assigned in this school.", id: null };
  }

  if (
    parsed.data.profileImageUrl &&
    !isUploadedStudentPhoto(parsed.data.profileImageUrl, session.user.schoolId)
  ) {
    return { error: "Choose a photo uploaded to this school's Cloudinary folder.", id: null };
  }
  const passwordHash = parsed.data.password
    ? await hash(parsed.data.password, 12)
    : undefined;

  if (parsed.data.accountId) {
    const updated = await accounts.updateStudentForSchool(
      parsed.data.accountId,
      session.user.schoolId,
      {
        name: parsed.data.name,
        email: parsed.data.email,
        rollNumber: parsed.data.rollNumber,
        classId: parsed.data.classId,
        ...(passwordHash ? { passwordHash } : {}),
        ...(parsed.data.profileImageUrl
          ? { profileImageUrl: parsed.data.profileImageUrl }
          : {}),
      },
    );
    if (!updated) {
      return { error: "Student not found in your school.", id: null };
    }
    await writeActivity(session.user, {
      action: "student_updated",
      description: `Updated student ${parsed.data.name}`,
    });
    return { error: null, id: parsed.data.accountId };
  }

  const result = await accounts.create({
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    passwordHash: passwordHash!,
    role: "student",
    schoolId: session.user.schoolId,
    rollNumber: parsed.data.rollNumber.toUpperCase(),
    classId: parsed.data.classId,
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
  return { error: null, id: result._id.toString() };
}

export async function loadSchoolAdminStudents() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", students: [] };
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return { error: "Student accounts are unavailable without a database.", students: [] };
  }
  const students = await new AccountModel(await getDatabase()).listBySchoolId(
    session.user.schoolId,
    "student",
  );
  return {
    error: null,
    students: students.map((student) => ({
      id: student._id.toString(),
      name: student.name,
      email: student.email,
      rollNumber: student.rollNumber ?? "",
      classId: student.classId ?? "",
      profileImageUrl: student.profileImageUrl ?? null,
    })),
  };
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
      const response = await fetch(school.logoUrl, { cache: "no-store" });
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
