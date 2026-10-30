import type { Db, WithId } from "mongodb";

export type SubscriptionStatus = "trial" | "active" | "past_due" | "cancelled";

export type SubscriptionRecord = {
  schoolId: string;
  plan: string;
  status: SubscriptionStatus;
  startedAt: Date;
  renewsAt: Date | null;
};

export type StoredSubscription = WithId<SubscriptionRecord>;

export class SubscriptionModel {
  constructor(private readonly database: Db) {}

  async list(): Promise<StoredSubscription[]> {
    return this.database
      .collection<SubscriptionRecord>("subscriptions")
      .find({})
      .sort({ renewsAt: 1 })
      .toArray();
  }
}
