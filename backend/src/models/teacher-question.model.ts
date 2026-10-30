import type { Db, WithId } from "mongodb";

export type QuestionOption = {
  label: string;
  text: string;
};

export type TeacherQuestionRecord = {
  schoolId: string;
  createdBy: string;
  subjectId: string;
  classId: string;
  chapter?: string;
  prompt: string;
  options: QuestionOption[];
  correctOptionLabel: string;
  marks: number;
  difficulty: "easy" | "medium" | "hard";
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type StoredTeacherQuestion = WithId<TeacherQuestionRecord>;

export class TeacherQuestionModel {
  constructor(private readonly database: Db) {}

  async listByTeacher(
    teacherId: string,
    schoolId: string,
  ): Promise<StoredTeacherQuestion[]> {
    return this.database
      .collection<TeacherQuestionRecord>("questions")
      .find({ schoolId, createdBy: teacherId, isArchived: false })
      .sort({ createdAt: -1 })
      .toArray();
  }
}
