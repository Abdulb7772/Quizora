import { compare } from "bcryptjs";

import type { UserModel, UserRecord } from "../models/user.model";

type BigDataCloudResponse = {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
};

function joinLocationParts(parts: unknown[]) {
  const uniqueParts = [
    ...new Set(
      parts.filter(
        (part): part is string =>
          typeof part === "string" && part.trim().length > 0,
      ),
    ),
  ];

  return uniqueParts.length > 0 ? uniqueParts.join(", ") : undefined;
}

export async function resolveLocationLabel(
  latitude: number,
  longitude: number,
) {
  try {
    const nominatimUrl = new URL("https://nominatim.openstreetmap.org/reverse");
    nominatimUrl.searchParams.set("lat", latitude.toString());
    nominatimUrl.searchParams.set("lon", longitude.toString());
    nominatimUrl.searchParams.set("format", "jsonv2");
    nominatimUrl.searchParams.set("zoom", "18");
    nominatimUrl.searchParams.set("accept-language", "en");

    const response = await fetch(nominatimUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Quizora/1.0 (location display)",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.warn(
        `Primary reverse geocoding failed with status ${response.status}.`,
      );
    } else {
      const data = (await response.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          municipality?: string;
          suburb?: string;
          neighbourhood?: string;
          quarter?: string;
          road?: string;
          state?: string;
          country?: string;
        };
      };
      const address = data.address;
      const label = joinLocationParts([
        address?.neighbourhood ??
          address?.suburb ??
          address?.quarter ??
          address?.road,
        address?.city ??
          address?.town ??
          address?.village ??
          address?.municipality,
        address?.state,
        address?.country,
      ]);

      if (label) {
        return label;
      }
    }

    const fallbackUrl = new URL(
      "https://api.bigdatacloud.net/data/reverse-geocode-client",
    );
    fallbackUrl.searchParams.set("latitude", latitude.toString());
    fallbackUrl.searchParams.set("longitude", longitude.toString());
    fallbackUrl.searchParams.set("localityLanguage", "en");
    const fallbackResponse = await fetch(fallbackUrl, {
      signal: AbortSignal.timeout(5000),
    });

    if (!fallbackResponse.ok) {
      return undefined;
    }

    const fallbackData = (await fallbackResponse.json()) as BigDataCloudResponse;
    return joinLocationParts([
      fallbackData.city ?? fallbackData.locality,
      fallbackData.principalSubdivision,
      fallbackData.countryName,
    ]);
  } catch (error) {
    console.warn("Reverse geocoding request failed.", error);
    return undefined;
  }
}

export class AuthService {
  constructor(private readonly users: UserModel) {}

  private async saveLoginLocation(
    user: Awaited<ReturnType<UserModel["findActiveByEmail"]>>,
    loginLocation: UserRecord["latestLoginLocation"],
  ) {
    if (!user || !loginLocation) return;
    await this.users.updateLatestLoginLocation(user._id, loginLocation);
    if (loginLocation.label) return;

    const label = await resolveLocationLabel(
      loginLocation.latitude,
      loginLocation.longitude,
    );
    if (label) {
      await this.users.updateLatestLoginLocation(user._id, {
        ...loginLocation,
        label,
      });
    }
  }

  async authenticate(
    email: string,
    password: string,
    loginLocation?: UserRecord["latestLoginLocation"],
  ) {
    const user = await this.users.findActiveByEmail(email);

    if (!user || !(await compare(password, user.passwordHash))) {
      return null;
    }

    await this.saveLoginLocation(user, loginLocation);

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
    };
  }

  async authenticateStudent(
    rollNumber: string,
    password: string,
    loginLocation?: UserRecord["latestLoginLocation"],
  ) {
    const user = await this.users.findActiveStudentByRollNumber(rollNumber);

    if (!user || !(await compare(password, user.passwordHash))) {
      return null;
    }

    await this.saveLoginLocation(user, loginLocation);

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      rollNumber: user.rollNumber ?? rollNumber.toUpperCase(),
    };
  }
}
