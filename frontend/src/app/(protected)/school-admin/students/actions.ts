"use server";

import { hash } from "bcryptjs";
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
