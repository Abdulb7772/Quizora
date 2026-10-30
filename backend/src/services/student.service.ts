import type { StudentModel } from "../models/student.model";

export class StudentService {
  constructor(private readonly studentModel: StudentModel) {}

  async listAvailableTests(studentId: string, schoolId: string) {
    return this.studentModel.listAvailableTests(studentId, schoolId);
  }
}
