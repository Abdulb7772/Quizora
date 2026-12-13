export type AssessmentScoringQuestion =
  | {
      id?: unknown;
      correctOption?: unknown;
    }
  | Record<string, unknown>;

export function calculateAssessmentScore(
  questions: readonly AssessmentScoringQuestion[],
  answers: unknown,
  marksPerQuestion = 1,
) {
  const answerMap =
    answers && typeof answers === "object" && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)
      : {};
  const validMarksPerQuestion =
    Number.isFinite(marksPerQuestion) && marksPerQuestion > 0
      ? marksPerQuestion
      : 1;
  const correctAnswers = questions.reduce(
    (total, question) =>
      total +
      (typeof question.correctOption === "number" &&
      answerMap[String(question.id)] === question.correctOption
        ? 1
        : 0),
    0,
  );
  const score = Math.round(correctAnswers * validMarksPerQuestion * 100) / 100;
  const totalMarks =
    Math.round(questions.length * validMarksPerQuestion * 100) / 100;
  return {
    score,
    totalQuestions: questions.length,
    totalMarks,
    percentage: totalMarks
      ? Math.round((score / totalMarks) * 100)
      : 0,
  };
}
