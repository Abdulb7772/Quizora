import "server-only";

import { v2 as cloudinary } from "cloudinary";

import { SchoolModel } from "@backend/models/school.model";
import { getDatabase } from "@/lib/db/mongodb";

export function getSchoolLogoUrl(school: {
  logoUrl?: string;
  logoPublicId?: string;
}) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName || !school.logoPublicId) {
    return school.logoUrl;
  }

  cloudinary.config({ cloud_name: cloudName });
  return cloudinary.url(school.logoPublicId, {
    secure: true,
    resource_type: "image",
    type: "upload",
    transformation: [
      {
        width: 800,
        height: 800,
        crop: "limit",
        quality: "auto",
        fetch_format: "auto",
      },
    ],
  });
}

export async function getSchoolBranding(schoolId: string | null | undefined) {
  if (
    !schoolId ||
    !process.env.MONGODB_URI ||
    !process.env.MONGODB_DB_NAME
  ) {
    return null;
  }

  const school = await new SchoolModel(await getDatabase()).findByCode(schoolId);
  return school
    ? { name: school.name, logoUrl: getSchoolLogoUrl(school) }
    : null;
}
