import { connection } from "next/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { ActivityPageTracker } from "@/components/activity-page-tracker";
import { AuthSessionProvider } from "@/components/auth/session-provider";
import { StudentRestartWatcher } from "@/components/student-restart-watcher";

export const instant = false;

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  return (
    <AuthSessionProvider>
      <ActivityPageTracker />
      <StudentRestartWatcher />
      {children}
    </AuthSessionProvider>
  );
}
