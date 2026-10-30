import type { TeacherQuestionService } from "../services/teacher-question.service";

export class TeacherQuestionController {
  constructor(private readonly questionService: TeacherQuestionService) {}

  async listUploaded(teacherId: string, schoolId: string) {
    return this.questionService.listUploaded(teacherId, schoolId);
  }
}
