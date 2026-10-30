import type { SubscriptionService } from "../services/subscription.service";

export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  async list() {
    return this.subscriptionService.listSubscriptions();
  }
}
