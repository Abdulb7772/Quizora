import type { AccountService } from "../services/account.service";

export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  async list() {
    return this.accountService.listAccounts();
  }
}
