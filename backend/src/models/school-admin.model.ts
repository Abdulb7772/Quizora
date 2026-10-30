import type { Db, Document, WithId } from "mongodb";

export type SchoolAdminEntity =
  | "students"
  | "classes"
  | "subjects"
  | "devices"
  | "tests"
  | "datesheets"
  | "scores";

export type SchoolAdminRecord = Document & {
  schoolId: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export type StoredSchoolAdminRecord = WithId<SchoolAdminRecord>;

export class SchoolAdminModel {
  constructor(private readonly database: Db) {}

  async list(
    entity: SchoolAdminEntity,
    schoolId: string,
  ): Promise<StoredSchoolAdminRecord[]> {
    return this.database
      .collection<SchoolAdminRecord>(entity)
      .find({ schoolId })
      .sort({ createdAt: -1 })
      .toArray();
  }
}
