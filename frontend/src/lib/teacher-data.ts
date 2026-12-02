export type TeacherAssessment = {
  id: string;
  title: string;
  classId: string;
  subject: string;
  kind: "test" | "paper";
  showAnswers: boolean;
  durationMinutes: number;
  active?: boolean;
  createdAt: string;
};

export type TeacherMcq = {
  id: string;
  assessmentId: string;
  question: string;
  options: string[];
  correctOption?: number;
};

export type StudentAttempt = {
  id: string;
  assessmentId: string;
  studentRollNumber: string;
  answers: Record<string, number>;
  score: number;
  percentage: number;
  submittedAt: string;
  reason: "completed" | "time-ended" | "keyboard" | "mouse-left";
};

export const teacherAssessmentsStorageKey = "quizora-teacher-assessments";
export const teacherMcqsStorageKey = "quizora-teacher-mcqs";
export const studentAttemptsStorageKey = "quizora-student-attempts";
