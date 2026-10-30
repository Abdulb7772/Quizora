import type { TeacherQuestionModel } from "../models/teacher-question.model";

export class TeacherQuestionService {
  constructor(private readonly questionModel: TeacherQuestionModel) {}

  async listUploaded(teacherId: string, schoolId: string) {
    return this.questionModel.listByTeacher(teacherId, schoolId);
  }
}
