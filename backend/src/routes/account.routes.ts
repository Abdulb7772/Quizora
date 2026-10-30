import type { Db } from "mongodb";

import { AccountController } from "../controllers/account.controller";
import { AccountModel } from "../models/account.model";
import { AccountService } from "../services/account.service";

export function createAccountController(database: Db) {
  return new AccountController(new AccountService(new AccountModel(database)));
}
