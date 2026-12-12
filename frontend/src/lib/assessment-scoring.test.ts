import { describe, expect, it } from "vitest";

import { calculateAssessmentScore } from "./assessment-scoring";

describe("assessment scoring", () => {
  it("grades each submitted option against that question's current answer key", () => {
    const result = calculateAssessmentScore(
      [
        { id: "question-1", correctOption: 2 },
        { id: "question-2", correctOption: 0 },
      ],
      { "question-1": 2, "question-2": 1 },
    );

    expect(result).toEqual({
      score: 1,
      totalQuestions: 2,
      percentage: 50,
    });
  });

  it("does not award points when the answer key is not set", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1" }],
      { "question-1": 0 },
    );

    expect(result.score).toBe(0);
    expect(result.totalQuestions).toBe(1);
  });
});
