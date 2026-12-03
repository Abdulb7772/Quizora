import type { Db, Document, WithId } from "mongodb";

export type SchoolAdminEntity =
  | "students"
  | "classes"
  | "subjects"
  | "devices"
  | "tests"
  | "datesheets"
  | "terms"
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

  async listAll(entity: SchoolAdminEntity): Promise<StoredSchoolAdminRecord[]> {
    return this.database
      .collection<SchoolAdminRecord>(entity)
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
  }

  async save(
    entity: SchoolAdminEntity,
    schoolId: string,
    record: Document & { id: string },
  ) {
    const now = new Date();
    const { createdAt, ...fields } = record;
    await this.database.collection<SchoolAdminRecord>(entity).updateOne(
      { id: record.id, schoolId },
      {
        $set: {
          ...fields,
          schoolId,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: createdAt ?? now },
      },
      { upsert: true },
    );
  }

  async delete(
    entity: SchoolAdminEntity,
    id: string,
    schoolId: string,
  ): Promise<boolean> {
    const result = await this.database
      .collection<SchoolAdminRecord>(entity)
      .deleteOne({ id, schoolId });
    return result.deletedCount === 1;
  }
}
