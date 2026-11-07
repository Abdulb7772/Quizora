"use server";

import { hash } from "bcryptjs";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

const studentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  rollNumber: z.string().trim().min(1).max(30),
  classId: z.string().trim().min(1).max(80),
  password: z.string().min(8).max(128),
});

const studentPhotoSchema = z
  .instanceof(File)
  .refine((file) => file.size <= 5 * 1024 * 1024, "Photo must be 5 MB or smaller.")
  .refine(
    (file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type),
    "Photo must be a PNG, JPG, or WebP image.",
  );

async function uploadStudentPhoto(file: File) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const folder = process.env.CLOUDINARY_UPLOAD_FOLDER ?? "quizora/student-photos";
  const buffer = Buffer.from(await file.arrayBuffer());

  if (!cloudName || !apiKey || !apiSecret) {
    return `data:${file.type};base64,${buffer.toString("base64")}`;
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });

  return new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        type: "upload",
        transformation: [
          { width: 400, height: 400, crop: "fill", gravity: "auto", quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new Error("Cloudinary could not store the student photo."));
          return;
        }
        resolve(result.secure_url);
      },
    );
    stream.end(buffer);
  });
}

export async function uploadStudentPhotoAction(input: FormData) {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", photoUrl: null };
  }

  const photo = input.get("photo");
  const parsed = studentPhotoSchema.safeParse(photo);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid student photo.",
      photoUrl: null,
    };
  }

  try {
    return { error: null, photoUrl: await uploadStudentPhoto(parsed.data) };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not upload the student photo.",
      photoUrl: null,
    };
  }
}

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
    return { error: null, id: null };
  }

  const accounts = new AccountModel(await getDatabase());
  const existingRoll = await accounts.findByEmail(parsed.data.email);
  if (existingRoll) {
    return { error: "That email is already in use." };
  }

  const result = await accounts.create({
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    passwordHash: await hash(parsed.data.password, 12),
    role: "student",
    schoolId: session.user.schoolId,
    rollNumber: parsed.data.rollNumber.toUpperCase(),
    classId: parsed.data.classId,
    isActive: true,
    isVerified: true,
  });

  return { error: null, id: result._id.toString() };
}

export async function getSchoolRollSlipDetails() {
  const session = await auth();
  if (session?.user.role !== "school_admin" || !session.user.schoolId) {
    return { error: "Unauthorized.", school: null };
  }

  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB_NAME) {
    return {
      error: null,
      school: {
        name: "Demo School",
        contactPhone: "",
        contactEmail: "",
        logoDataUrl: null,
      },
    };
  }

  const school = await new SchoolModel(await getDatabase()).findByCode(
    session.user.schoolId,
  );
  if (!school) {
    return { error: "Your school profile could not be found.", school: null };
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

  return {
    error: null,
    school: {
      name: school.name,
      contactPhone: school.contactPhone ?? "",
      contactEmail: school.contactEmail ?? "",
      logoDataUrl,
    },
  };
}
