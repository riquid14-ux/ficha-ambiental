import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NORTHSTART_ASSET_KEYS } from "../shared/northstart-brand";
import { NORTHSTART_WELCOME_FILM_KEY } from "../shared/northstart-film";
const run = promisify(execFile);
const script = path.resolve("ops/migrate-brand-assets.mjs");
let root: string, source: string;
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), "pga-migration-root-")); source = await fs.mkdtemp(path.join(os.tmpdir(), "pga-migration-source-")); });
afterEach(async () => { await fs.rm(root, { recursive: true, force: true }); await fs.rm(source, { recursive: true, force: true }); });
const env = () => ({ ...process.env, STORAGE_PROVIDER: "filesystem", STORAGE_ROOT: root, S3_BUCKET: "", S3_REGION: "", S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" });
async function list(set: string) { const result = await run(process.execPath, [script, "--list", "--set", set]); return JSON.parse(result.stdout).assets as { filename: string; key: string }[]; }
describe("importador de assets públicos offline", () => {
  it("cobre todas as chaves oficiais North Start e filme sem private imports", async () => {
    expect((await list("northstart")).map(item => item.key).sort()).toEqual(Object.values(NORTHSTART_ASSET_KEYS).sort());
    expect((await list("film")).map(item => item.key)).toEqual([NORTHSTART_WELCOME_FILM_KEY]);
    expect((await list("legacy")).length).toBe(18);
    const media = (await list("media")).map(item => item.key);
    expect(media).toContain("start_campus_logo_be5e1215.png"); expect(media).toContain("sc-datacenter-1_78c8d65f.jpg");
  });
  it("importa todos os assets sintéticos para filesystem com modes corretos sem S3", async () => {
    const assets = await list("all");
    for (const item of assets) await fs.writeFile(path.join(source, item.filename), Buffer.alloc(4100, 65));
    const result = await run(process.execPath, [script, source, "--set", "all"], { env: env() });
    expect(result.stdout).toContain(`carga de ${assets.length} assets públicos`);
    for (const item of assets) { const filename = path.join(root, item.key); expect((await fs.stat(filename)).mode & 0o777).toBe(0o640); expect((await fs.readFile(filename)).length).toBe(4100); }
    expect((await fs.stat(path.join(root, "branding"))).mode & 0o777).toBe(0o750);
    expect((await fs.readdir(root)).some(item => item.startsWith(".pga-tmp-"))).toBe(false);
  });
  it("falha no preflight sem carga parcial quando falta um asset", async () => {
    await fs.writeFile(path.join(source, Object.values(NORTHSTART_ASSET_KEYS)[0]), Buffer.alloc(4100));
    await expect(run(process.execPath, [script, source, "--set", "northstart"], { env: env() })).rejects.toThrow();
    expect(await fs.readdir(root)).toEqual([]);
  });
  it("recusa symlink de destino para fora e não publica ficheiros privados da origem", async () => {
    await fs.writeFile(path.join(source, "northstart-welcome-20261107.mp4"), Buffer.alloc(4100));
    await fs.writeFile(path.join(source, "private-document.pdf"), "never-import");
    await fs.symlink(source, path.join(root, "branding"));
    await expect(run(process.execPath, [script, source, "--set", "film"], { env: env() })).rejects.toThrow();
    expect(await fs.readdir(source)).toEqual(["northstart-welcome-20261107.mp4", "private-document.pdf"]);
  });
});
