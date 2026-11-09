import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
let root: string;
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "pga-runtime-"));
  vi.stubEnv("HTTPS_PROXY", "http://proxy.invalid:3128");
  vi.stubEnv("https_proxy", undefined);
  vi.stubEnv("STORAGE_REQUIRE_MOUNT", "false");
  for (const [key, value] of Object.entries({ NODE_ENV: "production", STAND_RUNTIME_MODE: "corporate", AI_PROVIDER: "disabled", LLM_PROVIDER: "disabled", DATABASE_URL: "mysql://fixture@localhost/pga", JWT_SECRET: "synthetic-test-only-session-secret-32-characters", APP_BASE_URL: "https://northstart.invalid", VALKEY_URL: "redis://fixture@localhost:6379/2", SCHEDULER_TOKEN: "synthetic-test-only-scheduler-token", STORAGE_PROVIDER: "filesystem", STORAGE_ROOT: root, S3_BUCKET: "", S3_REGION: "", S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" })) vi.stubEnv(key, value);
  vi.resetModules();
});
afterEach(async () => { vi.unstubAllEnvs(); await fs.chmod(root, 0o700); await fs.rm(root, { recursive: true, force: true }); });
async function read() { return (await import("./runtime-config")).validateProductionRuntime(); }
describe("corporate filesystem runtime", () => {
  it("aceita filesystem local de teste com guard NFS explicitamente desativado", async () => { expect(await read()).toEqual({ valid: true, missing: [] }); });
  it("recusa egress corporativo sem proxy configurado", async () => { vi.stubEnv("HTTPS_PROXY", ""); expect((await read()).missing).toContain("HTTPS_PROXY"); });
  it("recusa erro de escrita na flag do guard NFS", async () => { vi.stubEnv("STORAGE_REQUIRE_MOUNT", "ture"); expect((await read()).missing).toContain("STORAGE_REQUIRE_MOUNT=true ou false"); });
  it.each(["", "relative", "/", "/nonexistent-pga-storage-test"]) ("recusa raiz %j sem a criar", async value => {
    vi.stubEnv("STORAGE_ROOT", value);
    const result = await read(); expect(result.valid).toBe(false); expect(result.missing.some(item => item.startsWith("STORAGE_ROOT"))).toBe(true);
  });
  it("recusa raiz sem permissão real de escrita", async () => {
    await fs.chmod(root, 0o500);
    const result = await read(); expect(result.valid).toBe(false); expect(result.missing.join()).toContain("STORAGE_ROOT");
  });
  it("recusa raiz symlink", async () => {
    await fs.symlink(root, path.join(root, "alias")); vi.stubEnv("STORAGE_ROOT", path.join(root, "alias"));
    expect((await read()).valid).toBe(false);
  });
  it.each(["manus", "unknown-provider"]) ("não permite %j em corporate", async value => {
    vi.stubEnv("STORAGE_PROVIDER", value); vi.resetModules(); expect((await read()).missing).toContain("STORAGE_PROVIDER=s3 ou filesystem");
  });
  it("mantém exigências S3 para provider s3", async () => {
    vi.stubEnv("STORAGE_PROVIDER", "s3"); vi.resetModules();
    expect((await read()).missing).toEqual(expect.arrayContaining(["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]));
  });
});
