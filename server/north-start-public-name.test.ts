import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NORTHSTART_NAME, NORTHSTART_REPORT_SIGNATURE, NORTHSTART_REPORT_SIGNATURE_EN, NORTHSTART_ASSET_KEYS } from '../shared/northstart-brand';
describe('North Start public identity', () => {
  it('uses the definitive application name', () => expect(NORTHSTART_NAME).toBe('North Start'));
  it('signs Portuguese and English reports correctly', () => { expect(NORTHSTART_REPORT_SIGNATURE).toContain('North Start'); expect(NORTHSTART_REPORT_SIGNATURE_EN).toContain('North Start'); });
  it('updates public HTML title without breaking technical keys', () => { expect(readFileSync('client/index.html','utf8')).toContain('North Start'); expect(NORTHSTART_ASSET_KEYS.logoDark).toMatch(/^northstart-/); });
  it('preserves the offline handover structure and checksum requirements', () => { const script=readFileSync('ops/create-it-handover-zip.sh','utf8'); expect(script).toContain('07_RELEASE_OFFLINE'); expect(script).toContain('SHA256SUMS.txt'); expect(script).toContain('git status --porcelain'); expect(script).toContain('docs/templates'); });
});
