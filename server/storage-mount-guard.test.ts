import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
let root='';
afterEach(async()=>{vi.unstubAllEnvs();vi.resetModules();if(root) await rm(root,{recursive:true,force:true});});
it('rejects an existing writable local directory when the IT NFS mount is required', async()=>{
  root=await mkdtemp(path.join(tmpdir(),'north-start-no-nfs-'));
  vi.stubEnv('STORAGE_PROVIDER','filesystem');vi.stubEnv('STORAGE_ROOT',root);vi.stubEnv('STORAGE_REQUIRE_MOUNT','true');vi.resetModules();
  const storage=await import('./storage');
  expect(storage.filesystemStorageConfigurationIssue()).toContain('STORAGE_ROOT');
  await expect(storage.storagePut('test/document.pdf',Buffer.from('synthetic'))).rejects.toThrow();
  expect(await readdir(root)).toEqual([]);
});
