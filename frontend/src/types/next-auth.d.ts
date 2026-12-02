import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role: "super_admin" | "school_admin" | "teacher" | "student";
    schoolId: string | null;
    rollNumber?: string | null;
  }

  interface Session {
    user: {
      id: string;
      role: User["role"];
      schoolId: string | null;
      rollNumber: string | null;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "super_admin" | "school_admin" | "teacher" | "student";
    schoolId?: string | null;
    rollNumber?: string | null;
  }
}
