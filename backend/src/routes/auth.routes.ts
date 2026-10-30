import type { Db } from "mongodb";

import { AuthController } from "../controllers/auth.controller";
import { UserModel } from "../models/user.model";
import { AuthService } from "../services/auth.service";

export function createAuthController(database: Db) {
  return new AuthController(new AuthService(new UserModel(database)));
}
