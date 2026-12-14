import type { Db, WithId } from "mongodb";

export type UserRole = "super_admin" | "school_admin" | "teacher" | "student";

export type TeacherClassAssignment = {
  classId: string;
  subjects: string[];
  isClassTeacher: boolean;
};

export type UserRecord = {
  email: string;
  name: string;
  passwordHash: string;
  encryptedPassword?: string;
  role: UserRole;
  schoolId: string | null;
  rollNumber?: string;
  classId?: string;
  subjects?: string[];
  isClassTeacher?: boolean;
  classAssignments?: TeacherClassAssignment[];
  classTeacherClassIds?: string[];
  profileImageUrl?: string;
  isActive: boolean;
  isVerified: boolean;
  latestLoginLocation?: {
    latitude: number;
    longitude: number;
    label?: string;
    capturedAt: Date;
  };
};

export type StoredUser = WithId<UserRecord>;

export class UserModel {
  constructor(private readonly database: Db) {}

  async findActiveByEmail(email: string): Promise<StoredUser | null> {
    return this.database.collection<UserRecord>("users").findOne({
      email: email.toLowerCase(),
      isActive: true,
    });
  }

  async findActiveStudentByRollNumber(rollNumber: string): Promise<StoredUser | null> {
    return this.database.collection<UserRecord>("users").findOne({
      rollNumber: rollNumber.trim().toUpperCase(),
      role: "student",
      isActive: true,
    });
  }

  async updateLatestLoginLocation(
    id: StoredUser["_id"],
    location: UserRecord["latestLoginLocation"],
  ) {
    if (!location) {
      return;
    }

    await this.database.collection<UserRecord>("users").updateOne(
      { _id: id },
      { $set: { latestLoginLocation: location } },
    );
  }
}
