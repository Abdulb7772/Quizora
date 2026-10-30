import type { Db } from "mongodb";

import { TeacherQuestionController } from "../controllers/teacher-question.controller";
import { TeacherQuestionModel } from "../models/teacher-question.model";
import { TeacherQuestionService } from "../services/teacher-question.service";

export function createTeacherQuestionController(database: Db) {
  return new TeacherQuestionController(
    new TeacherQuestionService(new TeacherQuestionModel(database)),
  );
}
