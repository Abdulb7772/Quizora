export const roles = [
  "super_admin",
  "school_admin",
  "teacher",
  "student",
] as const;

export type Role = (typeof roles)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && roles.includes(value as Role);
}
