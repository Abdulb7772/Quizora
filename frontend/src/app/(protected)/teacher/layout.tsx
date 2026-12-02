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
    <div className="min-h-screen bg-[linear-gradient(145deg,#07111f_0%,#0b1830_52%,#071b25_100%)] text-slate-100">
      <TeacherNav name={session.user.name ?? session.user.email ?? "Teacher"} />
      <main className="mx-auto max-w-7xl px-6 py-10 md:ml-12">{children}</main>
    </div>
  );
}
