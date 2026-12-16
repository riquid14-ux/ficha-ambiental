/** Generic settings use ASCII identifiers only. MySQL Unicode collations can
 * equate Unicode format/accent variants with protected canonical keys. */
export function isAsciiAppSettingKey(key: unknown): key is string {
  return (
    typeof key === "string" &&
    key.length > 0 &&
    key.length <= 255 &&
    !/[^A-Za-z0-9_.:/-]/.test(key)
  );
}
