export type AssessmentScoringQuestion = Record<string, unknown>;

export function calculateAssessmentScore(
  questions: readonly AssessmentScoringQuestion[],
  answers: unknown,
) {
  const answerMap =
    answers && typeof answers === "object" && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)
      : {};
  const score = questions.reduce(
    (total, question) =>
      total +
      (typeof question.correctOption === "number" &&
      answerMap[String(question.id)] === question.correctOption
        ? 1
        : 0),
    0,
  );
  return {
    score,
    totalQuestions: questions.length,
    percentage: questions.length
      ? Math.round((score / questions.length) * 100)
      : 0,
  };
}
