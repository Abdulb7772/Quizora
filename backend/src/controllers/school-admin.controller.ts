import type { SchoolAdminEntity } from "../models/school-admin.model";
import type { SchoolAdminService } from "../services/school-admin.service";

export class SchoolAdminController {
  constructor(private readonly schoolAdmin: SchoolAdminService) {}

  async list(entity: SchoolAdminEntity, schoolId: string) {
    return this.schoolAdmin.list(entity, schoolId);
  }
}
