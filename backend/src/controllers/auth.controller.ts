import { z } from "zod";

import { AuthService } from "../services/auth.service";

const credentialsSchema = z.object({
  email: z.string().trim().optional(),
  rollNumber: z.string().trim().optional(),
  password: z.string().min(1),
  loginLocation: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      capturedAt: z.coerce.date(),
    }),
});

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  async signIn(input: unknown) {
    const credentials = credentialsSchema.parse(input);
    if (credentials.rollNumber) {
      return this.authService.authenticateStudent(
        credentials.rollNumber,
        credentials.password,
        credentials.loginLocation,
      );
    }

    if (!credentials.email) {
      return null;
    }

    return this.authService.authenticate(credentials.email, credentials.password, credentials.loginLocation);
  }
}
