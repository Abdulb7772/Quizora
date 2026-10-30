import type { Db } from "mongodb";

import { SubscriptionController } from "../controllers/subscription.controller";
import { SubscriptionModel } from "../models/subscription.model";
import { SubscriptionService } from "../services/subscription.service";

export function createSubscriptionController(database: Db) {
  return new SubscriptionController(
    new SubscriptionService(new SubscriptionModel(database)),
  );
}
