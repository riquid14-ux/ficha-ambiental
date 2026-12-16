import { isDedicatedContentSetting } from "../shared/page-studio";
import { isAsciiAppSettingKey } from "../shared/app-setting-keys";
import { isDedicatedStandardsSetting } from "./standards-settings-policy";

export function isSecretAppSetting(key: string): boolean {
  return (
    key.toLowerCase().startsWith("scheduler_internal_") ||
    /(?:password|(?:^|_)pass(?:_|$)|secret|token|api_?key|credential)/i.test(
      key
    )
  );
}
export function isAdministrativeAppSetting(key: string): boolean {
  return key.toLowerCase().startsWith("email_") || isSecretAppSetting(key);
}
export function canReadAppSetting(role: string, key: string): boolean {
  return (
    isAsciiAppSettingKey(key) &&
    !isDedicatedStandardsSetting(key) &&
    !isDedicatedContentSetting(key) &&
    !isSecretAppSetting(key) &&
    (!isAdministrativeAppSetting(key) || role === "admin")
  );
}
