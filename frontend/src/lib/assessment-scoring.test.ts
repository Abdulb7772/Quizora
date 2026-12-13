import { describe, expect, it } from "vitest";

import { calculateAssessmentScore } from "./assessment-scoring";

describe("assessment scoring", () => {
  it("awards each question's mark value against the current answer key", () => {
    const result = calculateAssessmentScore(
      [
        { id: "question-1", correctOption: 2, marks: 2.5 },
        { id: "question-2", correctOption: 0, marks: 1.5 },
      ],
      { "question-1": 2, "question-2": 1 },
    );

    expect(result).toEqual({
      score: 2.5,
      totalQuestions: 2,
      totalMarks: 4,
      percentage: 63,
    });
  });

  it("does not award points when the answer key is not set", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1" }],
      { "question-1": 0 },
    );

    expect(result.score).toBe(0);
    expect(result.totalQuestions).toBe(1);
    expect(result.totalMarks).toBe(1);
  });

  it("uses one mark for older questions without a configured mark value", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1", correctOption: 3 }],
      { "question-1": 3 },
    );

    expect(result.score).toBe(1);
    expect(result.totalMarks).toBe(1);
  });
});
