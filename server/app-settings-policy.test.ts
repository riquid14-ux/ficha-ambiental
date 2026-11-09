import { describe, expect, it } from 'vitest';
import { canReadAppSetting, isAdministrativeAppSetting, isSecretAppSetting } from './app-settings-policy';
describe('settings secrets remain server-only',()=>{
  it('denies every role including admin the SMTP password and secret/token keys',()=>{for(const role of ['admin','dono_obra','pm','raa','ee','ee_partner','user','observador']) for(const key of ['email_smtp_pass','azure_openai_api_key','s3_secret_access_key','jwt_secret','reset_token']) expect(canReadAppSetting(role,key)).toBe(false);});
  it('reserves non-secret SMTP configuration for admin',()=>{expect(canReadAppSetting('admin','email_smtp_host')).toBe(true);expect(canReadAppSetting('dono_obra','email_smtp_host')).toBe(false);expect(isAdministrativeAppSetting('email_enabled')).toBe(true);});
  it('preserves public interface preferences',()=>{expect(canReadAppSetting('ee','image_dashboard')).toBe(true);expect(isSecretAppSetting('image_dashboard')).toBe(false);});
});
