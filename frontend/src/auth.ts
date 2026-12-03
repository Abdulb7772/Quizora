import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";

import { createAuthController } from "../../backend/src/routes/auth.routes";
import { getDatabase } from "@/lib/db/mongodb";
import { isRole } from "@/lib/auth/roles";
import { writeActivity } from "@/lib/server/activity-log";

const demoAccounts = [
  {
    id: "demo-super-admin",
    email: "superadmin@quizora.test",
    name: "Quizora Super Admin",
    role: "super_admin" as const,
    schoolId: null,
    passwordHash:
      "$2b$10$kqzReiDdK2OxUL1UC/qTA.OEd3yFkm.vPTeW/waaW2DaEl3u7FcrK",
  },
  {
    id: "demo-school-admin",
    email: "schooladmin@quizora.test",
    name: "Demo School Admin",
    role: "school_admin" as const,
    schoolId: "demo-school",
    passwordHash:
      "$2b$10$ZI9afTFhTotYgDvx1v0JZOiV5qU.IMC1whym3fyyd2uTCsNCPuKEO",
  },
  {
    id: "demo-teacher",
    email: "teacher@quizora.test",
    name: "Demo Teacher",
    role: "teacher" as const,
    schoolId: "demo-school",
    passwordHash:
      "$2b$10$aknlfKH7vRtYGoMqRPd5OeixwckmgYOFR9Mh3kCZIqGGla8Yfq5JW",
  },
  {
    id: "demo-student",
    email: "student@quizora.test",
    name: "Demo Student",
    role: "student" as const,
    schoolId: "demo-school",
    passwordHash:
      "$2b$10$ZR4nxoA5Gm3GCEwy68JFv.GHE17Zc/Z9tp90AiRD1LYopH9vGJ3iy",
  },
] as const;

const loginLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  capturedAt: z.string().datetime(),
});

function parseLoginLocation(value: unknown) {
  if (typeof value !== "string") {
    return undefined;
  }

  try {
    const parsed = loginLocationSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        rollNumber: { label: "Roll number", type: "text" },
        password: { label: "Password", type: "password" },
        loginLocation: { label: "Location", type: "text" },
      },
      async authorize(credentials) {
        if (process.env.NODE_ENV !== "production") {
          const email =
            typeof credentials.email === "string"
              ? credentials.email.toLowerCase()
              : "";
          const password =
            typeof credentials.password === "string"
              ? credentials.password
              : "";
          const rollNumber =
            typeof credentials.rollNumber === "string"
              ? credentials.rollNumber.toUpperCase()
              : "";
          const demoAccount = demoAccounts.find(
            (account) =>
              account.email === email ||
              (account.role === "student" && rollNumber === "DEMO-001"),
          );

          if (
            demoAccount &&
            (await compare(password, demoAccount.passwordHash))
          ) {
            return {
              id: demoAccount.id,
              email: demoAccount.email,
              name: demoAccount.name,
              role: demoAccount.role,
              schoolId: demoAccount.schoolId,
              ...(demoAccount.role === "student" ? { rollNumber: "DEMO-001" } : {}),
            };
          }
        }

        const database = await getDatabase();
        const controller = createAuthController(database);
        return controller.signIn({
          email: credentials.email,
          rollNumber: credentials.rollNumber,
          password: credentials.password,
          loginLocation: parseLoginLocation(credentials.loginLocation),
        });
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.schoolId = user.schoolId;
        token.rollNumber = user.rollNumber ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        if (typeof token.role === "string" && isRole(token.role)) {
          session.user.role = token.role;
        }
        session.user.schoolId =
          typeof token.schoolId === "string" || token.schoolId === null
            ? token.schoolId
            : null;
        session.user.rollNumber =
          typeof token.rollNumber === "string" ? token.rollNumber : null;
      }
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      if (!user.id || !user.role) {
        return;
      }
      try {
        await writeActivity(
          {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            schoolId: user.schoolId,
          },
          { action: "sign_in", description: "Signed in" },
        );
      } catch (error) {
        console.error("Sign-in activity could not be recorded:", error);
      }
    },
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      const user = "session" in message ? message.session?.user : null;
      const actorId =
        token && typeof token.sub === "string"
          ? token.sub
          : user && typeof user.id === "string"
            ? user.id
            : "";
      const role = token?.role ?? user?.role;
      if (!actorId || !role || !isRole(role)) {
        return;
      }
      try {
        await writeActivity(
          {
            id: actorId,
            name: token?.name ?? user?.name,
            email: token?.email ?? user?.email,
            role,
            schoolId: token?.schoolId ?? user?.schoolId ?? null,
          },
          { action: "sign_out", description: "Signed out" },
        );
      } catch (error) {
        console.error("Sign-out activity could not be recorded:", error);
      }
    },
  },
});
