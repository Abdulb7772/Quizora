import { connection } from "next/server";

import { AccountModel } from "@backend/models/account.model";
import { SchoolModel } from "@backend/models/school.model";
import { auth } from "@/auth";
import { SchoolProfileForm } from "@/components/school-admin/school-profile-form";
import { SectionHeader } from "@/components/school-admin/section-header";
import { getDatabase } from "@/lib/db/mongodb";
import { getSchoolLogoUrl } from "@/lib/server/school-branding";

export const instant = false;

export default async function SchoolAdminSettingsPage() {
  await connection();
  const session = await auth();
  const schoolId = session?.user.schoolId;
  const hasDatabaseConfig = Boolean(
    process.env.MONGODB_URI && process.env.MONGODB_DB_NAME,
  );
  const database = hasDatabaseConfig ? await getDatabase() : null;
  const school =
    database && schoolId
      ? await new SchoolModel(database).findByCode(schoolId)
      : null;
  const account =
    database && session?.user.id
      ? await new AccountModel(database).findById(session.user.id)
      : null;

  return (
    <div className="space-y-8">
      <SectionHeader
        description="Update your profile name, school identity, public contact details, login email, and password."
        eyebrow="Workspace / Settings"
        title="School profile"
      />
      <SchoolProfileForm
        adminName={account?.name ?? session?.user.name ?? ""}
        contactPhone={school?.contactPhone ?? ""}
        dataNotice={
          hasDatabaseConfig
            ? undefined
            : "MongoDB is not configured. Profile changes are unavailable for the built-in demo account."
        }
        loginEmail={account?.email ?? session?.user.email ?? ""}
        logoUrl={school ? getSchoolLogoUrl(school) ?? "" : ""}
        hasSavedLogo={Boolean(school?.logoUrl)}
        publicEmail={school?.contactEmail ?? ""}
        schoolName={school?.name ?? "Demo School"}
      />
    </div>
  );
}
