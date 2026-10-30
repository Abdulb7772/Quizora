"use server";

import { hash } from "bcryptjs";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { getDatabase } from "@/lib/db/mongodb";

const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(100, "Name must be 100 characters or less."),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254, "Email must be 254 characters or less."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or less."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export async function signUpSuperAdmin(input: unknown) {
  const enabled =
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_SUPER_ADMIN_SIGNUP === "true";

  if (!enabled) {
    return { error: "Super admin signup is disabled." };
  }

  const parsed = signupSchema.safeParse(input);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid signup details.",
    };
  }

  const database = await getDatabase();
  const email = parsed.data.email.toLowerCase();
  const existing = await database.collection("users").findOne({ email });

  if (existing) {
    return { error: "An account with this email already exists." };
  }

  await new AccountModel(database).create({
    name: parsed.data.name,
    email,
    passwordHash: await hash(parsed.data.password, 12),
    role: "super_admin",
    schoolId: null,
    isActive: true,
    isVerified: true,
  });

  return { error: null };
}
