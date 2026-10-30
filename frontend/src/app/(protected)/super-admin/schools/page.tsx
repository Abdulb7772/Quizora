import { connection } from "next/server";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import {
  SchoolManager,
  type SchoolRow,
} from "@/components/super-admin/schools";
import { getDatabase } from "@/lib/db/mongodb";

export const instant = false;

export default async function SchoolsPage() {
  await connection();
  const hasDatabaseConfig = Boolean(
    process.env.MONGODB_URI && process.env.MONGODB_DB_NAME,
  );
  const database = hasDatabaseConfig ? await getDatabase() : null;
  const [schools, accounts] = database
    ? await Promise.all([
        new SchoolModel(database).list(),
        new AccountModel(database).list(),
      ])
    : [[], []];

  const accountCounts = new Map<string, number>();

  for (const account of accounts) {
    if (account.schoolId) {
      accountCounts.set(
        account.schoolId,
        (accountCounts.get(account.schoolId) ?? 0) + 1,
      );
    }
  }

  const rows: SchoolRow[] = schools.map((school) => ({
    id: school._id.toString(),
    name: school.name,
    code: school.code,
    status: school.status,
    accountCount: accountCounts.get(school.code) ?? 0,
    createdAtLabel: new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(school.createdAt),
  }));

  return (
    <SchoolManager
      dataNotice={
        hasDatabaseConfig
          ? undefined
          : "MongoDB is not configured. Add MONGODB_URI and MONGODB_DB_NAME to frontend/.env.local to manage schools."
      }
      schools={rows}
    />
  );
}
