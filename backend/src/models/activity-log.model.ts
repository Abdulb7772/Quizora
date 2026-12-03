import { ObjectId, type Db, type WithId } from "mongodb";

export type ActivityRecord = {
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  schoolId: string | null;
  action: string;
  description: string;
  path?: string;
  readBy: string[];
  createdAt: Date;
};

export type StoredActivityRecord = WithId<ActivityRecord>;

export class ActivityLogModel {
  constructor(private readonly database: Db) {}

  async record(
    event: Omit<ActivityRecord, "readBy" | "createdAt">,
  ): Promise<void> {
    await this.database.collection<ActivityRecord>("activity_logs").insertOne({
      ...event,
      readBy: [],
      createdAt: new Date(),
    });
  }

  async list(limit = 100): Promise<StoredActivityRecord[]> {
    return this.database
      .collection<ActivityRecord>("activity_logs")
      .find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  }

  async unreadCount(superAdminId: string): Promise<number> {
    return this.database.collection<ActivityRecord>("activity_logs").countDocuments({
      readBy: { $ne: superAdminId },
    });
  }

  async markRead(id: string, superAdminId: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }
    const result = await this.database
      .collection<ActivityRecord>("activity_logs")
      .updateOne(
        { _id: new ObjectId(id) },
        { $addToSet: { readBy: superAdminId } },
      );
    return result.matchedCount === 1;
  }

  async markAllRead(superAdminId: string): Promise<void> {
    await this.database.collection<ActivityRecord>("activity_logs").updateMany(
      { readBy: { $ne: superAdminId } },
      { $addToSet: { readBy: superAdminId } },
    );
  }
}
