import { connection } from "next/server";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import { getDatabase } from "@/lib/db/mongodb";
import { AccountManagement, type ManagedAccount } from "@/components/super-admin/account-management";

export const instant = false;

export default async function AccountsPage() {
  await connection();
  const database = await getDatabase();
  const [accounts, schools] = await Promise.all([
    new AccountModel(database).list(),
    new SchoolModel(database).list(),
  ]);
  const managedAccounts: ManagedAccount[] = accounts
    .filter(
      (
        account,
      ): account is typeof account & {
        role: ManagedAccount["role"];
      } => account.role !== "super_admin",
    )
    .map((account) => ({
      id: account._id.toString(),
      name: account.name,
      email: account.email,
      role: account.role,
      schoolId: account.schoolId,
      isActive: account.isActive,
      isVerified: account.isVerified ?? false,
    }));

  return (
    <AccountManagement
      initialAccounts={managedAccounts}
      schools={schools
        .filter((school) => school.status === "active")
        .map((school) => ({ code: school.code, name: school.name }))}
    />
  );
}
