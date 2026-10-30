import type { PlatformSettingsValues } from "@backend/models/platform-settings.model";

export type { PlatformSettingsValues };

export const timezoneOptions = [
  "UTC",
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
];

export const termStructureOptions: {
  value: PlatformSettingsValues["termStructure"];
  label: string;
}[] = [
  { value: "semester", label: "2 semesters" },
  { value: "trimester", label: "3 trimesters" },
  { value: "quarter", label: "4 quarters" },
];

export const currencyOptions: PlatformSettingsValues["currency"][] = [
  "USD",
  "PKR",
  "INR",
  "GBP",
  "EUR",
  "AED",
];

export function getDefaultPlatformSettings(): PlatformSettingsValues {
  const year = new Date().getUTCFullYear();

  return {
    platformName: "Quizora",
    supportEmail: "",
    timezone: "UTC",
    academicYear: `${year}-${year + 1}`,
    termStructure: "semester",
    curriculum: "",
    passingPercentage: 40,
    allowSelfRegistration: false,
    requireEmailVerification: true,
    sessionTimeoutMinutes: 60,
    passwordMinLength: 8,
    maintenanceMode: false,
    maintenanceMessage:
      "Quizora is undergoing scheduled maintenance. Please check back soon.",
    defaultTrialDays: 14,
    currency: "USD",
    notifyNewSchool: true,
    notifySubscription: true,
    weeklyDigest: false,
  };
}
