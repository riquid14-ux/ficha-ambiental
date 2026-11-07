import { TRPCError } from "@trpc/server";

export function isDedicatedStandardsSetting(key: unknown): boolean {
  return typeof key === "string" && key.startsWith("standards:corporate:recommendation:");
}

/** Even Admin must use the dedicated, validated Standards mutation. */
export function assertGenericSettingAllowed(key: string) {
  if (isDedicatedStandardsSetting(key)) throw new TRPCError({ code: "FORBIDDEN", message: "Utilize as definições de Standards / Use Standards settings." });
}
