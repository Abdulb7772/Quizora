import type { SubscriptionModel } from "../models/subscription.model";

export class SubscriptionService {
  constructor(private readonly subscriptions: SubscriptionModel) {}

  async listSubscriptions() {
    return this.subscriptions.list();
  }
}
