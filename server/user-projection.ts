import type { User } from "../drizzle/schema";

/** Campos internos que não pertencem ao DTO de utilizador. */
export const SENSITIVE_USER_FIELDS = [
  "passwordHash",
  "totpSecret",
  "passwordResetToken",
  "passwordResetExpiry",
  "lastTotpStep",
] as const;

export type SafeUser = Omit<
  User,
  (typeof SENSITIVE_USER_FIELDS)[number] | "totpEnabled"
> & { totpEnabled: boolean };

/** Não modifica a linha interna; remove também lastTotpStep se existir no futuro. */
export function toSafeUser(user: User): SafeUser {
  const copy = { ...user, totpEnabled: Boolean(user.totpEnabled) };
  for (const field of SENSITIVE_USER_FIELDS) Reflect.deleteProperty(copy, field);
  return copy;
}
