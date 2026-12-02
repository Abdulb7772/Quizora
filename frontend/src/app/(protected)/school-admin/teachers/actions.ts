"use server";

import { hash } from "bcryptjs";
import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { getDatabase } from "@/lib/db/mongodb";

const teacherAccountSchema = z.object({
  accountId: z.string().trim().optional(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128).optional(),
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
    return { error: null, id: parsed.data.accountId ?? null };
  }

  const accounts = new AccountModel(await getDatabase());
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
        ...(parsed.data.password
          ? { passwordHash: await hash(parsed.data.password, 12) }
          : {}),
      },
    );

    return updatedAccount
      ? { error: null, id: updatedAccount._id.toString() }
      : { error: "The teacher account could not be updated.", id: null };
  }

  const account = await accounts.create({
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name,
    passwordHash: await hash(parsed.data.password!, 12),
    role: "teacher",
    schoolId: session.user.schoolId,
    isActive: true,
    isVerified: true,
  });

  return { error: null, id: account._id.toString() };
}
