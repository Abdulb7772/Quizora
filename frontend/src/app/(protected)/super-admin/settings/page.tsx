import { connection } from "next/server";

import { PlatformSettingsModel } from "@backend/models/platform-settings.model";
import { SettingsForm } from "@/components/super-admin/settings";
import { getDatabase } from "@/lib/db/mongodb";
import {
  getDefaultPlatformSettings,
  type PlatformSettingsValues,
} from "@/lib/platform-settings";

export const instant = false;

export default async function SuperAdminSettingsPage() {
  await connection();

  const hasDatabaseConfig = Boolean(
    process.env.MONGODB_URI && process.env.MONGODB_DB_NAME,
  );
  const database = hasDatabaseConfig ? await getDatabase() : null;
  const stored = database
    ? await new PlatformSettingsModel(database).get()
    : null;

  const defaults = getDefaultPlatformSettings();
  const storedValues: Partial<PlatformSettingsValues> = stored ?? {};
  const initialSettings: PlatformSettingsValues = {
    ...defaults,
    ...storedValues,
  };

  const lastSavedLabel = stored?.updatedAt
    ? `${new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(stored.updatedAt)} UTC`
    : null;

  return (
    <SettingsForm
      dataNotice={
        hasDatabaseConfig
          ? undefined
          : "MongoDB is not configured. Add MONGODB_URI and MONGODB_DB_NAME to frontend/.env.local to save platform settings."
      }
      initialSettings={initialSettings}
      lastSavedLabel={lastSavedLabel}
      system={{
        appUrl: process.env.APP_URL ?? "Not configured",
        environment: process.env.NODE_ENV ?? "development",
        database: hasDatabaseConfig ? "Configured" : "Not configured",
      }}
    />
  );
}
