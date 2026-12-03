import { hash } from "bcryptjs";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { getDatabase } from "@/lib/db/mongodb";
import { writeActivity } from "@/lib/server/activity-log";

const createAccountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  role: z.enum(["school_admin", "teacher", "student"]),
  schoolId: z.string().trim().min(1).max(120),
});

const statusSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

const deleteSchema = z.object({
  id: z.string().min(1),
});

const updateAccountSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128).optional().or(z.literal("")),
  role: z.enum(["school_admin", "teacher", "student"]),
  schoolId: z.string().trim().min(1).max(120),
});

async function requireSuperAdmin() {
  const session = await auth();
  return session?.user?.role === "super_admin" ? session.user : null;
}

export async function POST(request: Request) {
  const actor = await requireSuperAdmin();
  if (!actor) {
    return NextResponse.json({ error: "Super Admin access required" }, { status: 403 });
  }

  try {
    const input = createAccountSchema.parse(await request.json());
    const database = await getDatabase();
    const accounts = new AccountModel(database);
    const existing = await database.collection("users").findOne({
      email: input.email.toLowerCase(),
    });

    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const account = await accounts.create({
      ...input,
      email: input.email.toLowerCase(),
      passwordHash: await hash(input.password, 12),
      isActive: true,
      isVerified: false,
    });

    await writeActivity(actor, {
      action: "account_created",
      description: `Created ${account.role.replace("_", " ")} account for ${account.name}`,
    });
    return NextResponse.json({
      account: {
        id: account._id.toString(),
        name: account.name,
        email: account.email,
        role: account.role,
        schoolId: account.schoolId,
        isActive: account.isActive,
        isVerified: account.isVerified,
      },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid account details" }, { status: 400 });
    }

    console.error("Super Admin account creation failed", error);
    return NextResponse.json({ error: "Unable to create account" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const actor = await requireSuperAdmin();
  if (!actor) {
    return NextResponse.json({ error: "Super Admin access required" }, { status: 403 });
  }

  try {
    const input = await request.json();
    if ("isActive" in input) {
      const status = statusSchema.parse(input);
      const updated = await new AccountModel(await getDatabase()).setActive(
        status.id,
        status.isActive,
      );

      if (!updated) {
        return NextResponse.json({ error: "Account was not found" }, { status: 404 });
      }

      await writeActivity(actor, {
        action: status.isActive ? "account_activated" : "account_deactivated",
        description: `${status.isActive ? "Activated" : "Deactivated"} an account`,
      });
      return NextResponse.json({ isActive: status.isActive });
    }

    const accountInput = updateAccountSchema.parse(input);
    if (!ObjectId.isValid(accountInput.id)) {
      return NextResponse.json({ error: "Account was not found" }, { status: 404 });
    }

    const database = await getDatabase();
    const existing = await database.collection("users").findOne({
      email: accountInput.email.toLowerCase(),
    });

    if (existing && existing._id.toString() !== accountInput.id) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const updated = await new AccountModel(database).updateManagedAccount(
      accountInput.id,
      {
        name: accountInput.name,
        email: accountInput.email,
        role: accountInput.role,
        schoolId: accountInput.schoolId,
        ...(accountInput.password ? { passwordHash: await hash(accountInput.password, 12) } : {}),
      },
    );

    if (!updated) {
      return NextResponse.json({ error: "Account was not found" }, { status: 404 });
    }

    await writeActivity(actor, {
      action: "account_updated",
      description: `Updated ${updated.role.replace("_", " ")} account for ${updated.name}`,
    });
    return NextResponse.json({
      account: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        role: updated.role,
        schoolId: updated.schoolId,
        isActive: updated.isActive,
        isVerified: updated.isVerified,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid account update" }, { status: 400 });
    }

    console.error("Super Admin account update failed", error);
    return NextResponse.json({ error: "Unable to update account" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const actor = await requireSuperAdmin();
  if (!actor) {
    return NextResponse.json({ error: "Super Admin access required" }, { status: 403 });
  }

  try {
    const input = deleteSchema.parse(await request.json());
    const account = await new AccountModel(await getDatabase()).findById(input.id);
    const deleted = await new AccountModel(await getDatabase()).delete(input.id);

    if (!deleted) {
      return NextResponse.json({ error: "Account was not found or cannot be deleted" }, { status: 404 });
    }

    if (account) {
      await writeActivity(actor, {
        action: "account_deleted",
        description: `Deleted ${account.role.replace("_", " ")} account for ${account.name}`,
      });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid account deletion request" }, { status: 400 });
    }

    console.error("Super Admin account deletion failed", error);
    return NextResponse.json({ error: "Unable to delete account" }, { status: 500 });
  }
}
