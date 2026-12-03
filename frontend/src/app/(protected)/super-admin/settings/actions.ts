"use server";

import { compare, hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { PlatformSettingsModel } from "@backend/models/platform-settings.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const settingsSchema = z
  .object({
    platformName: z
      .string()
      .trim()
      .min(2, "Platform name must be at least 2 characters.")
      .max(80, "Platform name must be 80 characters or less."),
    supportEmail: z.union([
      z.literal(""),
      z.string().trim().email("Enter a valid support email."),
    ]),
    timezone: z.string().trim().min(1, "Choose a timezone."),
    academicYear: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{4}$/, "Use the format YYYY-YYYY."),
    termStructure: z.enum(["semester", "trimester", "quarter"]),
    curriculum: z
      .string()
      .trim()
      .max(120, "Curriculum must be 120 characters or less."),
    passingPercentage: z.coerce
      .number()
      .int()
      .min(0, "Passing percentage cannot be negative.")
      .max(100, "Passing percentage cannot exceed 100."),
    allowSelfRegistration: z.boolean(),
    requireEmailVerification: z.boolean(),
    sessionTimeoutMinutes: z.coerce
      .number()
      .int()
      .min(5, "Session timeout must be at least 5 minutes.")
      .max(1440, "Session timeout cannot exceed 24 hours."),
    passwordMinLength: z.coerce
      .number()
      .int()
      .min(6, "Password length must be at least 6 characters.")
      .max(64, "Password length cannot exceed 64 characters."),
    maintenanceMode: z.boolean(),
    maintenanceMessage: z
      .string()
      .trim()
      .max(300, "Maintenance message must be 300 characters or less."),
    defaultTrialDays: z.coerce
      .number()
      .int()
      .min(0, "Trial length cannot be negative.")
      .max(365, "Trial length cannot exceed 365 days."),
    currency: z.enum(["USD", "PKR", "INR", "GBP", "EUR", "AED"]),
    notifyNewSchool: z.boolean(),
    notifySubscription: z.boolean(),
    weeklyDigest: z.boolean(),
  })
  .refine(
    (data) =>
      !data.maintenanceMode || data.maintenanceMessage.trim().length > 0,
    {
      message: "Add a maintenance message when maintenance mode is on.",
      path: ["maintenanceMessage"],
    },
  );

async function requireSuperAdmin() {
  const session = await auth();

  if (session?.user?.role !== "super_admin") {
    throw new Error("Unauthorized");
  }

  return session;
}

export async function savePlatformSettings(input: unknown) {
  const session = await requireSuperAdmin();

  const parsed = settingsSchema.safeParse(input);

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Invalid platform settings.",
    };
  }

  const database = await getDatabase();
  await new PlatformSettingsModel(database).save(parsed.data);
  await writeActivity(session.user, {
    action: "platform_settings_updated",
    description: "Updated platform settings",
  });
  refresh();

  return { error: null };
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be 128 characters or less."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from the current password.",
    path: ["newPassword"],
  });

export async function changeSuperAdminPassword(input: unknown) {
  const session = await requireSuperAdmin();
  const parsed = passwordSchema.safeParse(input);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid password details.",
    };
  }

  const userId = session.user.id;

  if (!userId || !ObjectId.isValid(userId)) {
    return {
      error:
        "Password changes are not available for the built-in demo account. Sign in with a database account.",
    };
  }

  const accounts = new AccountModel(await getDatabase());
  const account = await accounts.findById(userId);

  if (!account) {
    return { error: "Your account could not be found." };
  }

  if (!(await compare(parsed.data.currentPassword, account.passwordHash))) {
    return { error: "Current password is incorrect." };
  }

  const updated = await accounts.updatePassword(
    userId,
    await hash(parsed.data.newPassword, 12),
  );

  if (!updated) {
    return { error: "Could not update your password. Try again." };
  }

  await writeActivity(session.user, {
    action: "account_updated",
    description: "Changed super admin account password",
  });
  return { error: null };
}
