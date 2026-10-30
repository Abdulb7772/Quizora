import type { Db } from "mongodb";

import { StudentController } from "../controllers/student.controller";
import { StudentModel } from "../models/student.model";
import { StudentService } from "../services/student.service";

export function createStudentController(database: Db) {
  return new StudentController(new StudentService(new StudentModel(database)));
}
