import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { TeacherNav } from "@/components/teacher/nav";
import { getSchoolBranding } from "@/lib/server/school-branding";

export const instant = false;

export default async function TeacherLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user || session.user.role !== "teacher") {
    redirect("/teacher/login");
  }
  const school = await getSchoolBranding(session.user.schoolId);

  return (
    <div className="min-h-screen min-w-0 bg-[linear-gradient(145deg,#07111f_0%,#0b1830_52%,#071b25_100%)] text-slate-100">
      <TeacherNav
        logoUrl={school?.logoUrl}
        name={session.user.name ?? session.user.email ?? "Teacher"}
        schoolName={school?.name ?? "School"}
      />
      <main className="mx-auto min-w-0 max-w-7xl px-3 py-6 sm:px-6 sm:py-10 md:ml-12">{children}</main>
    </div>
  );
}
