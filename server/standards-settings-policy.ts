import { TRPCError } from "@trpc/server";
import { isDedicatedContentSetting } from "../shared/page-studio";
import { isAsciiAppSettingKey } from "../shared/app-setting-keys";

export function isDedicatedStandardsSetting(key: unknown): boolean {
  return (
    typeof key === "string" &&
    key.toLowerCase().startsWith("standards:corporate:recommendation:")
  );
}

/** Even Admin must use the dedicated, validated Standards mutation. */
export function assertGenericSettingAllowed(key: string) {
  // MySQL unicode_ci ignores some Unicode format characters. Validate the key
  // alphabet, rather than trying to reproduce the entire collation in JavaScript.
  if (!isAsciiAppSettingKey(key))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Formato de chave inválido.",
    });
  if (isDedicatedContentSetting(key))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Utilize a área dedicada de conteúdos ou GHG.",
    });
  if (isDedicatedStandardsSetting(key))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Utilize as definições de Standards / Use Standards settings.",
    });
}
