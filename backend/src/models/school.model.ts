import { ObjectId, type Db, type WithId } from "mongodb";

export type SchoolStatus = "active" | "inactive";

export type SchoolRecord = {
  name: string;
  code: string;
  status: SchoolStatus;
  contactPhone?: string;
  contactEmail?: string;
  logoUrl?: string;
  logoPublicId?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type StoredSchool = WithId<SchoolRecord>;

export type SchoolInput = Pick<SchoolRecord, "name" | "code" | "status">;

export class SchoolModel {
  constructor(private readonly database: Db) {}

  private get schools() {
    return this.database.collection<SchoolRecord>("schools");
  }

  async list(): Promise<StoredSchool[]> {
    return this.schools.find({}).sort({ name: 1 }).toArray();
  }

  async findById(id: string): Promise<StoredSchool | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }

    return this.schools.findOne({ _id: new ObjectId(id) });
  }

  async findByCode(code: string): Promise<StoredSchool | null> {
    return this.schools.findOne({ code });
  }

  async create(input: SchoolInput): Promise<StoredSchool> {
    const now = new Date();
    const record: SchoolRecord = { ...input, createdAt: now, updatedAt: now };
    const result = await this.schools.insertOne(record);

    return { ...record, _id: result.insertedId };
  }

  async update(
    id: string,
    input: Pick<SchoolInput, "name" | "status">,
  ): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.schools.updateOne(
      { _id: new ObjectId(id) },
      { $set: { ...input, updatedAt: new Date() } },
    );

    return result.matchedCount > 0;
  }

  async updateProfileByCode(
    code: string,
    input: Pick<
      SchoolRecord,
      | "name"
      | "contactPhone"
      | "contactEmail"
      | "logoUrl"
      | "logoPublicId"
    >,
  ): Promise<boolean> {
    const result = await this.schools.updateOne(
      { code },
      { $set: { ...input, updatedAt: new Date() } },
    );

    return result.matchedCount > 0;
  }

  async clearLogoByCode(code: string): Promise<boolean> {
    const result = await this.schools.updateOne(
      { code },
      {
        $unset: { logoUrl: "", logoPublicId: "" },
        $set: { updatedAt: new Date() },
      },
    );

    return result.matchedCount > 0;
  }

  async remove(id: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }

    const result = await this.schools.deleteOne({ _id: new ObjectId(id) });
    return result.deletedCount > 0;
  }
}
