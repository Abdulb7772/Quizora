"use server";

import { compare, hash } from "bcryptjs";
import { v2 as cloudinary } from "cloudinary";
import { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const profileSchema = z.object({
  adminName: z.string().trim().min(2, "Your name must be at least 2 characters.").max(120),
  schoolName: z.string().trim().min(2, "School name must be at least 2 characters.").max(120),
  contactPhone: z.string().trim().max(40, "Contact number must be 40 characters or less."),
  publicEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid public email.")]),
  loginEmail: z.string().trim().email("Enter a valid login email."),
});

const logoSchema = z
  .instanceof(File)
  .refine((file) => file.size <= 5 * 1024 * 1024, "Logo must be 5 MB or smaller.")
  .refine(
    (file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type),
    "Logo must be a PNG, JPG, or WebP image.",
  );

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(8, "New password must be at least 8 characters.").max(128),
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

async function requireSchoolAdmin() {
  const session = await auth();

  if (session?.user?.role !== "school_admin" || !session.user.schoolId) {
    throw new Error("Unauthorized");
  }

  return session;
}

async function uploadSchoolLogo(file: File) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const folder = process.env.CLOUDINARY_UPLOAD_FOLDER ?? "quizora/school-logos";

  if (!cloudName || !apiKey || !apiSecret) {
    const buffer = Buffer.from(await file.arrayBuffer());
    return {
      secureUrl: `data:${file.type};base64,${buffer.toString("base64")}`,
      publicId: undefined,
    };
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  const buffer = Buffer.from(await file.arrayBuffer());

  return new Promise<{ secureUrl: string; publicId: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        type: "upload",
        transformation: [
          {
            width: 800,
            height: 800,
            crop: "limit",
            quality: "auto",
            fetch_format: "auto",
          },
        ],
      },
      (error, result) => {
        if (error || !result?.secure_url || !result.public_id) {
          reject(new Error("Cloudinary could not store the school logo."));
          return;
        }
        resolve({
          secureUrl: cloudinary.url(result.public_id, {
            secure: true,
            resource_type: "image",
            type: "upload",
            transformation: [
              {
                width: 800,
                height: 800,
                crop: "limit",
                quality: "auto",
                fetch_format: "auto",
              },
            ],
          }),
          publicId: result.public_id,
        });
      },
    );
    stream.end(buffer);
  });
}

export async function saveSchoolProfile(input: FormData) {
  const session = await requireSchoolAdmin();
  const parsed = profileSchema.safeParse({
    adminName: input.get("adminName"),
    schoolName: input.get("schoolName"),
    contactPhone: input.get("contactPhone"),
    publicEmail: input.get("publicEmail"),
    loginEmail: input.get("loginEmail"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid school profile." };
  }

  const database = await getDatabase();
  const accounts = new AccountModel(database);
  const schoolId = session.user.schoolId;

  if (!schoolId) {
    return { error: "Your account is not assigned to a school." };
  }

  if (!ObjectId.isValid(session.user.id)) {
    return {
      error: "Profile changes are not available for the built-in demo account.",
    };
  }

  const emailOwner = await accounts.findByEmail(parsed.data.loginEmail);

  if (emailOwner && emailOwner._id.toString() !== session.user.id) {
    return { error: "That login email is already in use by another school admin." };
  }

  const logoInput = input.get("schoolLogo");
  let logoUrl: string | undefined;
  let logoPublicId: string | undefined;
  if (logoInput instanceof File && logoInput.size > 0) {
    const parsedLogo = logoSchema.safeParse(logoInput);
    if (!parsedLogo.success) {
      return { error: parsedLogo.error.issues[0]?.message ?? "Invalid school logo." };
    }

    try {
      const uploadedLogo = await uploadSchoolLogo(parsedLogo.data);
      logoUrl = uploadedLogo.secureUrl;
      logoPublicId = uploadedLogo.publicId;
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Could not upload the school logo. Try again.",
      };
    }
  }

  const savedSchool = await new SchoolModel(database).updateProfileByCode(
    schoolId,
    {
      name: parsed.data.schoolName,
      contactPhone: parsed.data.contactPhone,
      contactEmail: parsed.data.publicEmail.toLowerCase(),
      ...(logoUrl ? { logoUrl } : {}),
      ...(logoPublicId ? { logoPublicId } : {}),
    },
  );

  if (!savedSchool) {
    return { error: "School profile could not be found." };
  }

  const savedAccount = await accounts.updateProfileForRole(
    session.user.id,
    {
      name: parsed.data.adminName,
      email: parsed.data.loginEmail,
    },
    "school_admin",
    schoolId,
  );

  if (!savedAccount) {
    return { error: "Could not update your school admin account." };
  }

  await writeActivity(session.user, {
    action: "school_updated",
    description: `Updated school profile for ${parsed.data.schoolName}`,
  });
  refresh();
  return { error: null };
}

export async function changeSchoolAdminPassword(input: unknown) {
  const session = await requireSchoolAdmin();
  const parsed = passwordSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid password details." };
  }

  if (!ObjectId.isValid(session.user.id)) {
    return {
      error: "Password changes are not available for the built-in demo account.",
    };
  }

  const accounts = new AccountModel(await getDatabase());
  const account = await accounts.findById(session.user.id);

  if (!account || account.role !== "school_admin" || account.schoolId !== session.user.schoolId) {
    return { error: "Your school admin account could not be found." };
  }

  if (!(await compare(parsed.data.currentPassword, account.passwordHash))) {
    return { error: "Current password is incorrect." };
  }

  const updated = await accounts.updatePasswordForRole(
    session.user.id,
    await hash(parsed.data.newPassword, 12),
    "school_admin",
  );

  if (!updated) {
    return { error: "Could not update your password. Try again." };
  }
  await writeActivity(session.user, {
    action: "account_updated",
    description: "Changed school admin account password",
  });
  return { error: null };
}

export async function removeSchoolLogo() {
  const session = await requireSchoolAdmin();
  const schoolId = session.user.schoolId;

  if (!schoolId) {
    return { error: "Your account is not assigned to a school." };
  }

  const database = await getDatabase();
  const schoolModel = new SchoolModel(database);
  const school = await schoolModel.findByCode(schoolId);

  if (!school) {
    return { error: "School profile could not be found." };
  }

  if (school.logoPublicId) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return { error: "Cloudinary is not configured. The logo could not be removed." };
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });

    try {
      const result = await cloudinary.uploader.destroy(school.logoPublicId, {
        resource_type: "image",
        type: "upload",
        invalidate: true,
      });

      if (result.result !== "ok" && result.result !== "not found") {
        return { error: "Cloudinary could not remove the school logo." };
      }
    } catch {
      return { error: "Cloudinary could not remove the school logo." };
    }
  }

  const cleared = await schoolModel.clearLogoByCode(schoolId);
  if (!cleared) {
    return { error: "School profile could not be updated." };
  }

  await writeActivity(session.user, {
    action: "school_updated",
    description: `Removed the logo from ${school.name}`,
  });
  refresh();
  return { error: null };
}
