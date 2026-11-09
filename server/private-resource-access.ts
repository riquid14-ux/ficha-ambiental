import { requiresTwoFactorEnrollment, type TwoFactorPolicyUser } from "../shared/two-factor-policy";

export type PrivateResourceUser = TwoFactorPolicyUser & {
  mustChangePassword?: number | boolean | null;
  accountStatus?: string | null;
};

/** Called after authentication, before resource scope and before retrieving bytes. */
export function canReadPrivateResources(user: PrivateResourceUser | null | undefined): boolean {
  return Boolean(user
    && (user.accountStatus === undefined || user.accountStatus === "active")
    && !user.mustChangePassword
    && !requiresTwoFactorEnrollment(user));
}

/** Null/absent legacy configuration is compatible; malformed saved ACLs deny access. */
export function hasConfiguredModule(value: unknown, module: string): boolean {
  if (value === null || value === undefined || value === "") return true;
  if (typeof value !== "string") return false;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every(item => typeof item === "string") && parsed.includes(module);
  } catch { return false; }
}
