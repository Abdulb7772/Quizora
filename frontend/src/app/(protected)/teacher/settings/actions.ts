"use server";

import { compare, hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  });

async function requireTeacher() {
  const session = await auth();
  if (session?.user.role !== "teacher" || !session.user.id) {
    throw new Error("Unauthorized");
  }
  return session;
}

export async function saveTeacherProfile(input: unknown) {
  const session = await requireTeacher();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid profile details." };
  }
  if (!ObjectId.isValid(session.user.id)) {
    return { error: "Profile changes are unavailable for the built-in demo account." };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const existing = await accounts.findByEmail(parsed.data.email);
  if (existing && existing._id.toString() !== session.user.id) {
    return { error: "That email is already in use." };
  }

  const updated = await accounts.updateProfileForRole(
    session.user.id,
    parsed.data,
    "teacher",
  );
  return updated ? { error: null } : { error: "Could not update your profile." };
}

export async function changeTeacherPassword(input: unknown) {
  const session = await requireTeacher();
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid password details." };
  }
  if (!ObjectId.isValid(session.user.id)) {
    return { error: "Password changes are unavailable for the built-in demo account." };
  }

  const accounts = new AccountModel(await getDatabase());
  const account = await accounts.findById(session.user.id);
  if (!account || account.role !== "teacher") {
    return { error: "Your teacher account could not be found." };
  }
  if (!(await compare(parsed.data.currentPassword, account.passwordHash))) {
    return { error: "Current password is incorrect." };
  }

  const updated = await accounts.updatePasswordForRole(
    session.user.id,
    await hash(parsed.data.newPassword, 12),
    "teacher",
  );
  return updated ? { error: null } : { error: "Could not update your password." };
}
