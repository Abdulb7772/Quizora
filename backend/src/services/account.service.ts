import type { AccountModel } from "../models/account.model";

export class AccountService {
  constructor(private readonly accounts: AccountModel) {}

  async listAccounts() {
    return this.accounts.list();
  }
}
