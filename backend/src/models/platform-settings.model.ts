import type { Db } from "mongodb";

export type PlatformSettingsValues = {
  platformName: string;
  supportEmail: string;
  timezone: string;
  academicYear: string;
  termStructure: "semester" | "trimester" | "quarter";
  curriculum: string;
  passingPercentage: number;
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  sessionTimeoutMinutes: number;
  passwordMinLength: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  defaultTrialDays: number;
  currency: "USD" | "PKR" | "INR" | "GBP" | "EUR" | "AED";
  notifyNewSchool: boolean;
  notifySubscription: boolean;
  weeklyDigest: boolean;
};

export type PlatformSettingsRecord = PlatformSettingsValues & {
  _id: string;
  updatedAt: Date;
};

const SETTINGS_ID = "platform";

export class PlatformSettingsModel {
  constructor(private readonly database: Db) {}

  private get settings() {
    return this.database.collection<PlatformSettingsRecord>("platform_settings");
  }

  async get(): Promise<PlatformSettingsRecord | null> {
    return this.settings.findOne({ _id: SETTINGS_ID });
  }

  async save(input: PlatformSettingsValues): Promise<PlatformSettingsRecord> {
    const updatedAt = new Date();
    const saved = await this.settings.findOneAndUpdate(
      { _id: SETTINGS_ID },
      { $set: { ...input, updatedAt } },
      { upsert: true, returnDocument: "after" },
    );

    return saved ?? { _id: SETTINGS_ID, ...input, updatedAt };
  }
}
