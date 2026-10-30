import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { StudentNav } from "@/components/student/nav";

export const instant = false;

export default async function StudentLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user || session.user.role !== "student") {
    redirect("/student/login");
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <StudentNav name={session.user.name ?? session.user.email ?? "Student"} />
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
