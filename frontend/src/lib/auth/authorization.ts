import type { Role } from "@/lib/auth/roles";

export type AuthenticatedUser = {
  id: string;
  role: Role;
  schoolId: string | null;
};

export function canAccessSchool(
  user: AuthenticatedUser,
  schoolId: string,
): boolean {
  return user.role === "super_admin" || user.schoolId === schoolId;
}
