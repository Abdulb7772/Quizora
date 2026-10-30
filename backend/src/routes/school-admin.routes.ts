import type { Db } from "mongodb";

import { SchoolAdminController } from "../controllers/school-admin.controller";
import { SchoolAdminModel } from "../models/school-admin.model";
import { SchoolAdminService } from "../services/school-admin.service";

export function createSchoolAdminController(database: Db) {
  return new SchoolAdminController(
    new SchoolAdminService(new SchoolAdminModel(database)),
  );
}
