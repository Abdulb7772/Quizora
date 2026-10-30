import type {
  SchoolAdminEntity,
  SchoolAdminModel,
} from "../models/school-admin.model";

export class SchoolAdminService {
  constructor(private readonly schoolAdmin: SchoolAdminModel) {}

  async list(entity: SchoolAdminEntity, schoolId: string) {
    return this.schoolAdmin.list(entity, schoolId);
  }
}
