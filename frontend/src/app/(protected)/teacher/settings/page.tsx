import { connection } from "next/server";

import { AccountModel } from "@backend/models/account.model";
import { auth } from "@/auth";
import { TeacherSettingsForm } from "@/components/teacher/settings-form";
import { getDatabase } from "@/lib/db/mongodb";

export const instant = false;

export default async function TeacherSettingsPage() {
  await connection();
  const session = await auth();
  const account =
    session?.user.id && /^[a-f\d]{24}$/i.test(session.user.id)
      ? await new AccountModel(await getDatabase()).findById(session.user.id)
      : null;

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Teacher workspace</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Settings</h1>
      <p className="mt-2 text-slate-400">Manage your profile, password, and test defaults.</p>
      <div className="mt-8">
        <TeacherSettingsForm
          email={account?.email ?? session?.user.email ?? ""}
          name={account?.name ?? session?.user.name ?? ""}
        />
      </div>
    </div>
  );
}
