import { auth } from "@/auth";
import { SchoolAdminDashboard } from "@/components/school-admin/dashboard";

export const instant = false;

export default async function SchoolAdminDashboardPage() {
  const session = await auth();
  return session?.user ? <SchoolAdminDashboard /> : null;
}
