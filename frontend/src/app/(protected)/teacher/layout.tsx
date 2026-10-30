import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { TeacherNav } from "@/components/teacher/nav";

export const instant = false;

export default async function TeacherLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user || session.user.role !== "teacher") {
    redirect("/teacher/login");
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <TeacherNav name={session.user.name ?? session.user.email ?? "Teacher"} />
      <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>
    </div>
  );
}
