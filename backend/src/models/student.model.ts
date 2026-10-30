import type { Db, Document, WithId } from "mongodb";

export type StudentTestRecord = Document & {
  schoolId: string;
  assignedStudentIds?: string[];
  status?: "draft" | "published" | "closed";
  startsAt?: Date;
  endsAt?: Date;
};

export type StoredStudentTest = WithId<StudentTestRecord>;

export class StudentModel {
  constructor(private readonly database: Db) {}

  async listAvailableTests(
    studentId: string,
    schoolId: string,
  ): Promise<StoredStudentTest[]> {
    return this.database
      .collection<StudentTestRecord>("tests")
      .find({
        schoolId,
        status: "published",
        $or: [
          { assignedStudentIds: { $exists: false } },
          { assignedStudentIds: studentId },
        ],
      })
      .sort({ startsAt: 1 })
      .toArray();
  }
}
