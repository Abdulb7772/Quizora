import { describe, expect, it } from "vitest";

import { teacherCanAccessAssessment } from "./teacher-scope";

describe("teacher assignment scope", () => {
  const assignment = {
    classId: "class-a",
    subjects: ["Math"],
    classAssignments: [
      { classId: "class-a", subjects: ["Math"], isClassTeacher: true },
      { classId: "class-b", subjects: ["Science"], isClassTeacher: false },
    ],
  };

  it("allows assessment access for an assigned class and subject", () => {
    expect(
      teacherCanAccessAssessment(assignment, {
        classId: "class-b",
        subject: "Science",
      }),
    ).toBe(true);
  });

  it("does not allow cross-matched class and subject assignments", () => {
    expect(
      teacherCanAccessAssessment(assignment, {
        classId: "class-a",
        subject: "Science",
      }),
    ).toBe(false);
  });

  it("matches subject names without case sensitivity", () => {
    expect(
      teacherCanAccessAssessment(assignment, {
        classId: "class-a",
        subject: "math",
      }),
    ).toBe(true);
  });
});
