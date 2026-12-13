export type AssessmentScoringQuestion =
  | {
      id?: unknown;
      correctOption?: unknown;
      marks?: unknown;
    }
  | Record<string, unknown>;

export function calculateAssessmentScore(
  questions: readonly AssessmentScoringQuestion[],
  answers: unknown,
) {
  const answerMap =
    answers && typeof answers === "object" && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)
      : {};
  const totalMarks = questions.reduce((total, question) => {
    const marks =
      typeof question.marks === "number" && Number.isFinite(question.marks)
        ? question.marks
        : 1;
    return total + marks;
  }, 0);
  const rawScore = questions.reduce((total, question) => {
    const marks =
      typeof question.marks === "number" && Number.isFinite(question.marks)
        ? question.marks
        : 1;
    return total +
      (typeof question.correctOption === "number" &&
      answerMap[String(question.id)] === question.correctOption
        ? marks
        : 0);
  }, 0);
  const score = Math.round(rawScore * 100) / 100;
  return {
    score,
    totalQuestions: questions.length,
    totalMarks: Math.round(totalMarks * 100) / 100,
    percentage: totalMarks
      ? Math.round((score / totalMarks) * 100)
      : 0,
  };
}
