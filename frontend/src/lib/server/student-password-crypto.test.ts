import { afterEach, describe, expect, it } from "vitest";

import {
  decryptStudentPassword,
  encryptStudentPassword,
} from "./student-password-crypto";

const originalAuthSecret = process.env.AUTH_SECRET;

afterEach(() => {
  if (originalAuthSecret === undefined) {
    delete process.env.AUTH_SECRET;
  } else {
    process.env.AUTH_SECRET = originalAuthSecret;
  }
});

describe("student password encryption", () => {
  it("decrypts a password encrypted with the configured auth secret", () => {
    process.env.AUTH_SECRET = "test-auth-secret-that-is-at-least-32-characters";
    const password = "StudentPass123";
    const encryptedPassword = encryptStudentPassword(password);

    expect(encryptedPassword).not.toContain(password);
    expect(decryptStudentPassword(encryptedPassword)).toBe(password);
  });

  it("rejects encrypted passwords when the auth secret has changed", () => {
    process.env.AUTH_SECRET = "test-auth-secret-that-is-at-least-32-characters";
    const encryptedPassword = encryptStudentPassword("StudentPass123");
    process.env.AUTH_SECRET = "a-different-test-auth-secret-that-is-32-chars";

    expect(() => decryptStudentPassword(encryptedPassword)).toThrow();
  });
});
