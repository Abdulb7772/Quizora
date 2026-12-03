import type { Db, WithId } from "mongodb";
import { ObjectId } from "mongodb";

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
  | "subjects"
  | "profileImageUrl"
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
  | "subjects"
  | "profileImageUrl"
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

  async findStudentBySchoolRollNumber(
    schoolId: string,
    rollNumber: string,
    excludeId?: string,
  ): Promise<StoredAccount | null> {
    const { ObjectId } = await import("mongodb");
    return this.database.collection<AccountRecord>("users").findOne(
      {
        schoolId,
        role: "student",
        rollNumber: rollNumber.toUpperCase(),
        ...(excludeId && ObjectId.isValid(excludeId)
          ? { _id: { $ne: new ObjectId(excludeId) } }
          : {}),
      },
      { projection: { passwordHash: 0 } },
    );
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
      ...(account.rollNumber ? { rollNumber: account.rollNumber } : {}),
      ...(account.classId ? { classId: account.classId } : {}),
      ...(account.subjects ? { subjects: account.subjects } : {}),
      ...(account.profileImageUrl ? { profileImageUrl: account.profileImageUrl } : {}),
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

  async delete(id: string): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").deleteOne({
      _id: new ObjectId(id),
      role: { $ne: "super_admin" },
    });

    return result.deletedCount === 1;
  }

  async deleteForSchool(
    id: string,
    schoolId: string,
    role: "teacher" | "student",
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");
    if (!ObjectId.isValid(id)) {
      return false;
    }
    const result = await this.database.collection<UserRecord>("users").deleteOne({
      _id: new ObjectId(id),
      schoolId,
      role,
    });
    return result.deletedCount === 1;
  }

  async deactivateStudentForSchool(id: string, schoolId: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      { _id: new ObjectId(id), schoolId, role: "student", isActive: true },
      { $set: { isActive: false } },
    );
    return result.matchedCount === 1;
  }

  async updateManagedAccount(
    id: string,
    account: {
      name: string;
      email: string;
      role: Exclude<AccountRecord["role"], "super_admin">;
      schoolId: string;
      passwordHash?: string;
      classId?: string;
      subjects?: string[];
    },
    scopeSchoolId?: string,
    expectedRole?: Exclude<AccountRecord["role"], "super_admin">,
  ): Promise<StoredAccount | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }

    const result = await this.database.collection<UserRecord>("users").findOneAndUpdate(
      {
        _id: new ObjectId(id),
        role: expectedRole ?? { $ne: "super_admin" },
        ...(scopeSchoolId ? { schoolId: scopeSchoolId } : {}),
      },
      {
        $set: {
          name: account.name,
          email: account.email.toLowerCase(),
          role: account.role,
          schoolId: account.schoolId,
          ...(account.classId !== undefined ? { classId: account.classId } : {}),
          ...(account.subjects !== undefined ? { subjects: account.subjects } : {}),
          ...(account.passwordHash ? { passwordHash: account.passwordHash } : {}),
        },
      },
      { returnDocument: "after", projection: { passwordHash: 0 } },
    );

    return result;
  }

  async updateStudentForSchool(
    id: string,
    schoolId: string,
    student: {
      name: string;
      email: string;
      rollNumber: string;
      classId: string;
      subjects: string[];
      passwordHash?: string;
      profileImageUrl?: string;
    },
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");
    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      { _id: new ObjectId(id), role: "student", schoolId },
      {
        $set: {
          name: student.name,
          email: student.email.toLowerCase(),
          rollNumber: student.rollNumber,
          classId: student.classId,
          subjects: student.subjects,
          ...(student.passwordHash ? { passwordHash: student.passwordHash } : {}),
          ...(student.profileImageUrl
            ? { profileImageUrl: student.profileImageUrl }
            : {}),
        },
      },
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

  async updateLoginLocationLabel(
    id: string,
    latitude: number,
    longitude: number,
    label: string,
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      {
        _id: new ObjectId(id),
        "latestLoginLocation.latitude": latitude,
        "latestLoginLocation.longitude": longitude,
      },
      { $set: { "latestLoginLocation.label": label } },
    );

    return result.matchedCount === 1;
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

  async updateProfileForRole(
    id: string,
    profile: { name: string; email: string },
    role: AccountRecord["role"],
    scopeSchoolId?: string,
  ): Promise<boolean> {
    const { ObjectId } = await import("mongodb");

    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.database.collection<UserRecord>("users").updateOne(
      {
        _id: new ObjectId(id),
        role,
        ...(scopeSchoolId ? { schoolId: scopeSchoolId } : {}),
      },
      {
        $set: {
          name: profile.name,
          email: profile.email.toLowerCase(),
        },
      },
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
