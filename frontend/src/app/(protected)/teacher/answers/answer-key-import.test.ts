import { describe, expect, it } from "vitest";

import { parseAnswerKey } from "./answer-key-import";

describe("parseAnswerKey", () => {
  it("reads numbered answers from a table-style line", () => {
    const answers = parseAnswerKey("21. A\t22. B\t23. C\t24. A");

    expect([...answers.entries()]).toEqual([
      [21, 0],
      [22, 1],
      [23, 2],
      [24, 0],
    ]);
  });

  it("reads entries separated by newlines and accepts lowercase options", () => {
    const answers = parseAnswerKey("1. a\n2: b\n3) D");

    expect([...answers.entries()]).toEqual([
      [1, 0],
      [2, 1],
      [3, 3],
    ]);
  });

  it("rejects duplicated question numbers", () => {
    expect(() => parseAnswerKey("1. A, 1. B")).toThrow(
      "Question 1 appears more than once",
    );
  });
});
