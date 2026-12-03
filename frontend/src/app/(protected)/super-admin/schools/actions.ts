"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath, refresh } from "next/cache";
import { z } from "zod";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const codeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "School code must be at least 2 characters.")
  .max(40, "School code must be 40 characters or less.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers, and hyphens only.",
  );

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "School name must be at least 2 characters.")
    .max(100, "School name must be 100 characters or less."),
  code: codeSchema.optional(),
  status: z.enum(["active", "inactive"]),
});

const updateSchema = z.object({
  id: z.string().min(1),
  name: createSchema.shape.name,
  status: createSchema.shape.status,
});

const deleteSchema = z.object({
  id: z.string().min(1),
});

async function requireSuperAdmin() {
  const session = await auth();

  if (session?.user?.role !== "super_admin") {
    throw new Error("Unauthorized");
  }
  return session.user;
}

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid school details.";
}

function schoolSlug(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "school"
  );
}

export async function createSchool(input: unknown) {
  const actor = await requireSuperAdmin();

  const parsed = createSchema.safeParse(input);

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const database = await getDatabase();
  const schools = new SchoolModel(database);

  let code = parsed.data.code;

  if (!code) {
    do {
      code = `${schoolSlug(parsed.data.name)}-${randomBytes(3).toString("hex")}`;
    } while (await schools.findByCode(code));
  } else if (await schools.findByCode(code)) {
    return { error: "That school code is already in use." };
  }

  await schools.create({ ...parsed.data, code });
  await writeActivity(actor, {
    action: "school_created",
    description: `Created school ${parsed.data.name}`,
  });
  revalidatePath("/super-admin/accounts");
  refresh();

  return { error: null, code };
}

export async function updateSchool(input: unknown) {
  const actor = await requireSuperAdmin();

  const parsed = updateSchema.safeParse(input);

  if (!parsed.success) {
    return { error: firstIssue(parsed.error) };
  }

  const database = await getDatabase();
  const updated = await new SchoolModel(database).update(parsed.data.id, {
    name: parsed.data.name,
    status: parsed.data.status,
  });

  if (!updated) {
    return { error: "School not found." };
  }

  await writeActivity(actor, {
    action: "school_updated",
    description: `Updated school ${parsed.data.name}`,
  });
  refresh();
  return { error: null };
}

export async function deleteSchool(input: unknown) {
  const actor = await requireSuperAdmin();

  const parsed = deleteSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Invalid school." };
  }

  const database = await getDatabase();
  const schools = new SchoolModel(database);
  const school = await schools.findById(parsed.data.id);

  if (!school) {
    return { error: "School not found." };
  }

  const linkedAccounts = await new AccountModel(database).countBySchoolId(
    school.code,
  );

  if (linkedAccounts > 0) {
    return {
      error: `This school still has ${linkedAccounts} linked ${
        linkedAccounts === 1 ? "account" : "accounts"
      }. Move or remove them before deleting the school.`,
    };
  }

  await schools.remove(parsed.data.id);
  await writeActivity(actor, {
    action: "school_deleted",
    description: `Deleted school ${school.name}`,
  });
  refresh();

  return { error: null };
}
