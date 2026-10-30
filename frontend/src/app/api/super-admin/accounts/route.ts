import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { AccountModel } from "@backend/models/account.model";
import { getDatabase } from "@/lib/db/mongodb";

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

async function requireSuperAdmin() {
  const session = await auth();
  return session?.user?.role === "super_admin";
}

export async function POST(request: Request) {
  if (!(await requireSuperAdmin())) {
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
  if (!(await requireSuperAdmin())) {
    return NextResponse.json({ error: "Super Admin access required" }, { status: 403 });
  }

  try {
    const input = statusSchema.parse(await request.json());
    const updated = await new AccountModel(await getDatabase()).setActive(
      input.id,
      input.isActive,
    );

    if (!updated) {
      return NextResponse.json({ error: "Account was not found" }, { status: 404 });
    }

    return NextResponse.json({ isActive: input.isActive });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid account status request" }, { status: 400 });
    }

    console.error("Super Admin account status update failed", error);
    return NextResponse.json({ error: "Unable to update account status" }, { status: 500 });
  }
}
