import { describe, expect, it } from "vitest";

import { calculateAssessmentScore } from "./assessment-scoring";

describe("assessment scoring", () => {
  it("applies the assessment's mark value equally to each correct answer", () => {
    const result = calculateAssessmentScore(
      [
        { id: "question-1", correctOption: 2 },
        { id: "question-2", correctOption: 0 },
      ],
      { "question-1": 2, "question-2": 1 },
      2.5,
    );

    expect(result).toEqual({
      score: 2.5,
      mcqScore: 2.5,
      subjectiveMarks: 0,
      totalQuestions: 2,
      totalMarks: 5,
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
    expect(result.totalMarks).toBe(1);
  });

  it("defaults the assessment mark value to one", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1", correctOption: 3 }],
      { "question-1": 3 },
    );

    expect(result.score).toBe(1);
    expect(result.totalMarks).toBe(1);
  });

  it("falls back to one mark when the assessment value is invalid", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1", correctOption: 3 }],
      { "question-1": 3 },
      0,
    );

    expect(result.score).toBe(1);
    expect(result.totalMarks).toBe(1);
  });

  it("adds subjective marks into the earned and possible score", () => {
    const result = calculateAssessmentScore(
      [{ id: "question-1", correctOption: 3 }],
      { "question-1": 3 },
      2,
      3.5,
      5,
    );

    expect(result).toMatchObject({
      score: 5.5,
      mcqScore: 2,
      subjectiveMarks: 3.5,
      totalMarks: 7,
      percentage: 79,
    });
  });
});
