export const roles = [
  "super_admin",
  "school_admin",
  "teacher",
  "student",
] as const;

export type Role = (typeof roles)[number];

export function isRole(value: string): value is Role {
  return roles.includes(value as Role);
}
