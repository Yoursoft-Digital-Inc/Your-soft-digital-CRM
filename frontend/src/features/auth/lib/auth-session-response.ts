import { z } from "zod";
import type { AuthApiResponse } from "../services/auth-service";
import type { setAuthSession } from "./auth-storage";

const authenticatedResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    tokens: z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1).optional() }),
    user: z.object({
      firstName: z.string().optional(), lastName: z.string().optional(),
      email: z.string().optional(), avatar: z.string().nullable().optional(),
    }).passthrough().optional(),
    employee: z.unknown().optional(), tenant: z.unknown().optional(), permissions: z.unknown().optional(),
  }),
});

export function parseAuthSessionResponse(response: AuthApiResponse): Parameters<typeof setAuthSession>[0] {
  const { data } = authenticatedResponseSchema.parse(response);
  return { accessToken: data.tokens.accessToken, refreshToken: data.tokens.refreshToken,
    user: data.user, employee: data.employee, tenant: data.tenant, permissions: data.permissions };
}
