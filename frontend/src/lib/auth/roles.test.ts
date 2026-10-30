import { describe, expect, it } from "vitest";

import { canAccessSchool, type AuthenticatedUser } from "@/lib/auth/authorization";

describe("school authorization", () => {
  it("allows the super admin to access any school", () => {
    const user: AuthenticatedUser = {
      id: "admin-1",
      role: "super_admin",
      schoolId: null,
    };

    expect(canAccessSchool(user, "school-1")).toBe(true);
  });

  it("restricts school users to their own school", () => {
    const user: AuthenticatedUser = {
      id: "teacher-1",
      role: "teacher",
      schoolId: "school-1",
    };

    expect(canAccessSchool(user, "school-2")).toBe(false);
  });
});
