import type { StudentService } from "../services/student.service";

export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  async listAvailableTests(studentId: string, schoolId: string) {
    return this.studentService.listAvailableTests(studentId, schoolId);
  }
}
