import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { StudentNav } from "@/components/student/nav";
import { getSchoolBranding } from "@/lib/server/school-branding";

export const instant = false;

export default async function StudentLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user || session.user.role !== "student") {
    redirect("/student/login");
  }
  const school = await getSchoolBranding(session.user.schoolId);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[linear-gradient(145deg,#07111f_0%,#0b1830_52%,#071b25_100%)] text-slate-100">
      <StudentNav
        logoUrl={school?.logoUrl}
        name={session.user.name ?? session.user.email ?? "Student"}
        schoolName={school?.name ?? "School"}
      />
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
