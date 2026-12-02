import { connection } from "next/server";

import { AccountModel } from "@backend/models/account.model";
import { resolveLocationLabel } from "@backend/services/auth.service";
import { getDatabase } from "@/lib/db/mongodb";
import {
  SuperAdminDashboard,
  type DashboardAccount,
  type DashboardSchool,
} from "@/components/super-admin/dashboard";

export const instant = false;

export default async function SuperAdminDashboardPage() {
  await connection();
  const hasDatabaseConfig = Boolean(
    process.env.MONGODB_URI && process.env.MONGODB_DB_NAME,
  );
  const accountModel = hasDatabaseConfig
    ? new AccountModel(await getDatabase())
    : null;
  const accounts = accountModel ? await accountModel.list() : [];
  const schoolsById = new Map<string, DashboardSchool>();

  for (const account of accounts) {
    if (account.role === "super_admin") {
      continue;
    }

    const schoolId = account.schoolId ?? "unassigned";
    const school = schoolsById.get(schoolId) ?? { id: schoolId, accounts: [] };
    const storedLocation = account.latestLoginLocation;
    let locationLabel = storedLocation?.label;
    if (storedLocation && !locationLabel && accountModel) {
      locationLabel =
        (await resolveLocationLabel(
          storedLocation.latitude,
          storedLocation.longitude,
        )) ?? undefined;
      if (locationLabel) {
        await accountModel.updateLoginLocationLabel(
          account._id.toString(),
          storedLocation.latitude,
          storedLocation.longitude,
          locationLabel,
        );
      }
    }
    const dashboardAccount: DashboardAccount = {
      id: account._id.toString(),
      name: account.name,
      email: account.email,
      role: account.role,
      isActive: account.isActive,
      latestLoginLocation: storedLocation
        ? {
            latitude: storedLocation.latitude,
            longitude: storedLocation.longitude,
            label: locationLabel,
            capturedAt: storedLocation.capturedAt.toISOString(),
          }
        : undefined,
    };

    school.accounts.push(dashboardAccount);
    schoolsById.set(schoolId, school);
  }

  return (
    <SuperAdminDashboard
      dataNotice={
        hasDatabaseConfig
          ? undefined
          : "MongoDB is not configured. Add MONGODB_URI and MONGODB_DB_NAME to frontend/.env.local to load school and user profiles."
      }
      schools={[...schoolsById.values()]}
    />
  );
}
