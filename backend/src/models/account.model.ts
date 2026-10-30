import type { Db, WithId } from "mongodb";

import type { StoredUser, UserRecord, UserRole } from "./user.model";

export type AccountRecord = Pick<
  UserRecord,
  | "email"
  | "name"
  | "role"
  | "schoolId"
  | "isActive"
  | "isVerified"
  | "latestLoginLocation"
  | "rollNumber"
  | "classId"
> & {
  lastLoginAt?: Date;
};

export type StoredAccount = WithId<AccountRecord>;

export type NewAccount = Pick<
  UserRecord,
  | "email"
  | "name"
  | "passwordHash"
  | "role"
  | "schoolId"
  | "rollNumber"
  | "classId"
> & {
  isActive: boolean;
  isVerified: boolean;
};

export class AccountModel {
  constructor(private readonly database: Db) {}

  async list(): Promise<StoredAccount[]> {
    return this.database
      .collection<AccountRecord>("users")
      .find(
        {},
        {
          projection: {
            passwordHash: 0,
          },
        },
      )
      .sort({ name: 1 })
      .toArray();
  }

  async listBySchoolId(
    schoolId: string,
    role?: AccountRecord["role"],
  ): Promise<StoredAccount[]> {
    return this.database
      .collection<AccountRecord>("users")
      .find(
        { schoolId, ...(role ? { role } : {}) },
        { projection: { passwordHash: 0 } },
      )
      .sort({ name: 1 })
      .toArray();
  }

  async findByEmail(email: string): Promise<StoredAccount | null> {
    return this.database.collection<AccountRecord>("users").findOne({
      email: email.toLowerCase(),
    });
  }

  async create(account: NewAccount): Promise<StoredAccount> {
    const result = await this.database
      .collection<UserRecord>("users")
      .insertOne(account);

    return {
      _id: result.insertedId,
      email: account.email,
      name: account.name,
      role: account.role,
      schoolId: account.schoolId,
      isActive: account.isActive,
      isVerified: account.isVerified,
    };
  }

  async setActive(id: string, isActive: boolean): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      { _id: new ObjectId(id), role: { $ne: "super_admin" } },
      { $set: { isActive } },
    );

    return result.matchedCount === 1;
  }

  async countBySchoolId(schoolId: string): Promise<number> {
    return this.database
      .collection<AccountRecord>("users")
      .countDocuments({ schoolId });
  }

  async findById(id: string): Promise<StoredUser | null> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return null;
    }

    return this.database
      .collection<UserRecord>("users")
      .findOne({ _id: new ObjectId(id) });
  }

  async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database
      .collection<UserRecord>("users")
      .updateOne(
        { _id: new ObjectId(id), role: "super_admin" },
        { $set: { passwordHash } },
      );

    return result.matchedCount === 1;
  }

  async updateLoginEmail(
    id: string,
    email: string,
    role: AccountRecord["role"],
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      { _id: new ObjectId(id), role },
      { $set: { email: email.toLowerCase() } },
    );

    return result.matchedCount === 1;
  }

  async updatePasswordForRole(
    id: string,
    passwordHash: string,
    role: AccountRecord["role"],
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      { _id: new ObjectId(id), role },
      { $set: { passwordHash } },
    );

    return result.matchedCount === 1;
  }
}
