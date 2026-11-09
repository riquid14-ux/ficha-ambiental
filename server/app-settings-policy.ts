export function isSecretAppSetting(key: string): boolean { return key.startsWith('scheduler_internal_') || /(?:password|(?:^|_)pass(?:_|$)|secret|token|api_?key|credential)/i.test(key); }
export function isAdministrativeAppSetting(key: string): boolean { return key.startsWith('email_') || isSecretAppSetting(key); }
export function canReadAppSetting(role: string, key: string): boolean { return !isSecretAppSetting(key) && (!isAdministrativeAppSetting(key) || role === 'admin'); }
