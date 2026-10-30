import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { SchoolModel } from "@backend/models/school.model";
import { SchoolAdminNav } from "@/components/school-admin/nav";
import { getDatabase } from "@/lib/db/mongodb";

export const instant = false;

export default async function SchoolAdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user || session.user.role !== "school_admin") {
    redirect("/school-admin/login");
  }

  const hasDatabaseConfig = Boolean(
    process.env.MONGODB_URI && process.env.MONGODB_DB_NAME,
  );
  const school =
    hasDatabaseConfig && session.user.schoolId
      ? await new SchoolModel(await getDatabase()).findByCode(session.user.schoolId)
      : null;

  return (
    <div className="school-admin-shell relative min-h-screen overflow-hidden bg-[linear-gradient(145deg,#07111f_0%,#0b1830_52%,#071b25_100%)] text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-24 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-[-8rem] h-[30rem] w-[30rem] rounded-full bg-cyan-400/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-[-12rem] left-1/3 h-[28rem] w-[28rem] rounded-full bg-blue-600/10 blur-3xl" />
      <SchoolAdminNav
        logoUrl={school?.logoUrl}
        name={session.user.name ?? session.user.email ?? "School Admin"}
      />
      <main className="school-admin-main relative mx-auto max-w-7xl px-4 py-8 transition-[padding] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-6 sm:py-10 md:pl-20">{children}</main>
    </div>
  );
}
