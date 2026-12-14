export type TeacherAssessment = {
  id: string;
  title: string;
  classId: string;
  subject: string;
  kind: "test" | "paper";
  showAnswers: boolean;
  durationMinutes: number;
  marksPerQuestion?: number;
  subjectiveMaximumMarks?: number;
  active?: boolean;
  attemptCount?: number;
  createdAt: string;
};

export type TeacherMcq = {
  id: string;
  assessmentId: string;
  question: string;
  options: string[];
  scenarioId?: string;
  scenarioText?: string;
  scenarioImageUrl?: string;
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
  reason: "completed" | "time-ended" | "keyboard" | "mouse-left" | "teacher-ended";
  attemptNumber?: number;
  attemptCount?: number;
  status?: "in_progress" | "completed" | "interrupted" | "expired" | "closed";
  totalQuestions?: number;
  totalMarks?: number;
  mcqScore?: number;
  subjectiveMarks?: number;
  assessmentTitle?: string;
  showAnswers?: boolean;
  restartCount?: number;
};

export const teacherAssessmentsStorageKey = "quizora-teacher-assessments";
export const teacherMcqsStorageKey = "quizora-teacher-mcqs";
export const studentAttemptsStorageKey = "quizora-student-attempts";
