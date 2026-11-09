import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let root: string;
let outside: string;
let storage: typeof import("./storage");

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "pga-storage-"));
  outside = await fs.mkdtemp(path.join(os.tmpdir(), "pga-outside-"));
  vi.stubEnv("STORAGE_PROVIDER", "filesystem");
  vi.stubEnv("STORAGE_ROOT", root);
  vi.resetModules();
  storage = await import("./storage");
});
afterEach(async () => {
  vi.restoreAllMocks(); vi.unstubAllEnvs();
  await fs.rm(root, { recursive: true, force: true });
  await fs.rm(outside, { recursive: true, force: true });
});

describe("filesystem real e chaves seguras", () => {
  it.each(["", "/etc/passwd", "//absolute", "../outside", "a/../outside", "a/./b", "a//b", "a/", "C:/windows", "a\\b", "a%2F..", "a\0b", "a".repeat(501)])("rejeita %j em todas as operações", async key => {
    expect(() => storage.normalizeKey(key)).toThrow();
    for (const op of [storage.storageGet, storage.storageFetchObject, storage.storageExists, storage.storageDelete]) await expect(op(key)).rejects.toThrow();
    await expect(storage.storagePut(key, "never", "text/plain", { unique: false })).rejects.toThrow();
    expect(await fs.readdir(root)).toEqual([]);
  });
  it("grava/stream/exists/delete e só devolve URL same-origin", async () => {
    const result = await storage.storagePut("evidence/2026/test.pdf", Buffer.from("synthetic-pdf"), "application/pdf", { unique: false });
    expect(result).toEqual({ key: "evidence/2026/test.pdf", url: "/api/storage/object/evidence/2026/test.pdf" });
    expect(storage.storageProviderName()).toBe("filesystem");
    expect(await storage.storageExists(result.key)).toBe(true);
    const response = await storage.storageFetchObject(result.key);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(await response.text()).toBe("synthetic-pdf");
    await expect(storage.storageGetSignedUrl(result.key)).rejects.toThrow("storageFetchObject");
    await storage.storageDelete(result.key);
    await storage.storageDelete(result.key);
    expect(await storage.storageExists(result.key)).toBe(false);
    expect(await storage.storageExists("missing/child.pdf")).toBe(false);
    await storage.storageDelete("missing/child.pdf");
    await expect(storage.storageFetchObject(result.key)).rejects.toMatchObject({ name: "StorageObjectNotFoundError" });
  });
  it("aplica modes exatos 0750/0640 mesmo com umask restritivo", async () => {
    const old = process.umask(0o077);
    try {
      await storage.storagePut("private/nested/data.txt", "fixture", "text/plain", { unique: false });
      for (const dir of ["private", "private/nested"]) expect((await fs.stat(path.join(root, dir))).mode & 0o777).toBe(0o750);
      expect((await fs.stat(path.join(root, "private/nested/data.txt"))).mode & 0o777).toBe(0o640);
    } finally { process.umask(old); }
  });
  it("usa temporário e rename no mesmo diretório, sem expor conteúdo parcial", async () => {
    await storage.storagePut("concurrent.txt", "old", "text/plain", { unique: false });
    const realRename = fs.rename.bind(fs);
    let checked = false;
    vi.spyOn(fs, "rename").mockImplementation(async (from, to) => {
      expect(path.dirname(String(from))).toBe(path.dirname(String(to)));
      expect(path.basename(String(from))).toMatch(/^\.pga-tmp-/);
      expect(await fs.readFile(to, "utf8")).toBe("old");
      expect(await fs.readFile(from, "utf8")).toBe("new-complete");
      checked = true;
      await realRename(from, to);
    });
    await storage.storagePut("concurrent.txt", "new-complete", "text/plain", { unique: false });
    expect(checked).toBe(true);
    expect(await fs.readFile(path.join(root, "concurrent.txt"), "utf8")).toBe("new-complete");
    expect(await fs.readdir(root)).toEqual(["concurrent.txt"]);
  });
  it("mantém versão anterior e limpa temp quando rename falha", async () => {
    await storage.storagePut("kept.txt", "old", "text/plain", { unique: false });
    vi.spyOn(fs, "rename").mockRejectedValue(Object.assign(new Error("synthetic failure"), { code: "EIO" }));
    await expect(storage.storagePut("kept.txt", "new", "text/plain", { unique: false })).rejects.toThrow();
    expect(await fs.readFile(path.join(root, "kept.txt"), "utf8")).toBe("old");
    expect(await fs.readdir(root)).toEqual(["kept.txt"]);
  });
  it("nunca apaga destino após erro NFS ambíguo de rename", async () => {
    const realRename = fs.rename.bind(fs);
    vi.spyOn(fs, "rename").mockImplementation(async (from, to) => {
      await realRename(from, to);
      throw Object.assign(new Error("ambiguous NFS reply"), { code: "EIO" });
    });
    await expect(storage.storagePut("committed.txt", "complete", "text/plain", { unique: false })).rejects.toThrow();
    expect(await fs.readFile(path.join(root, "committed.txt"), "utf8")).toBe("complete");
  });
  it("rejeita symlinks de diretório, alvo, raiz e hardlinks sem tocar fora", async () => {
    await fs.writeFile(path.join(outside, "secret.txt"), "outside-safe");
    await fs.symlink(outside, path.join(root, "escape"));
    await fs.symlink(path.join(outside, "secret.txt"), path.join(root, "linked.txt"));
    await fs.link(path.join(outside, "secret.txt"), path.join(root, "hard.txt"));
    for (const key of ["escape/secret.txt", "linked.txt", "hard.txt"]) {
      for (const op of [storage.storageFetchObject, storage.storageExists, storage.storageDelete]) await expect(op(key)).rejects.toThrow();
      await expect(storage.storagePut(key, "bad", "text/plain", { unique: false })).rejects.toThrow();
    }
    expect(await fs.readFile(path.join(outside, "secret.txt"), "utf8")).toBe("outside-safe");
    vi.stubEnv("STORAGE_ROOT", path.join(root, "escape"));
    expect(storage.filesystemStorageConfigurationIssue()).not.toBeNull();
    await expect(storage.storagePut("outside.txt", "bad")).rejects.toThrow();
    expect(await fs.readdir(outside)).toEqual(["secret.txt"]);
  });
  it("rejeita diretório em vez de ficheiro", async () => {
    await fs.mkdir(path.join(root, "directory.txt"));
    await expect(storage.storageFetchObject("directory.txt")).rejects.toThrow();
    await expect(storage.storageDelete("directory.txt")).rejects.toThrow();
    await expect(storage.storagePut("directory.txt", "bad", "text/plain", { unique: false })).rejects.toThrow();
  });
  it("diretório aberto continua ancorado quando pathname é trocado por symlink", async () => {
    await storage.storagePut("pinned/file.txt", "inside", "text/plain", { unique: false });
    await fs.writeFile(path.join(outside, "file.txt"), "outside-safe");
    const realOpen = fs.open.bind(fs);
    let swapped = false;
    vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      const handle = await realOpen(...args);
      if (!swapped && String(args[0]).endsWith("/pinned")) {
        swapped = true;
        await fs.rename(path.join(root, "pinned"), path.join(root, "retained"));
        await fs.symlink(outside, path.join(root, "pinned"));
      }
      return handle;
    });
    expect(await (await storage.storageFetchObject("pinned/file.txt")).text()).toBe("inside");
    expect(await fs.readFile(path.join(outside, "file.txt"), "utf8")).toBe("outside-safe");
    await expect(storage.storageFetchObject("pinned/file.txt")).rejects.toThrow();
  });
  it("cancelamento de stream fecha descritor sem divulgar raiz", async () => {
    await storage.storagePut("cancel.bin", Buffer.alloc(4 * 1024 * 1024), "application/octet-stream", { unique: false });
    const before = (await fs.readdir("/proc/self/fd")).length;
    const response = await storage.storageFetchObject("cancel.bin");
    await response.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 30));
    expect((await fs.readdir("/proc/self/fd")).length).toBeLessThanOrEqual(before);
    const controller = new AbortController(); controller.abort();
    await expect(storage.storageFetchObject("cancel.bin", { signal: controller.signal })).rejects.toThrow();
  });
  it("streams concorrentes só observam objetos completos", async () => {
    const key = "atomic.txt", a = Buffer.alloc(262144, 65), b = Buffer.alloc(262144, 66);
    await storage.storagePut(key, a, "text/plain", { unique: false });
    let finished = false;
    const writer = (async () => { for (let i = 0; i < 15; i++) await storage.storagePut(key, i % 2 ? a : b, "text/plain", { unique: false }); finished = true; })();
    let reads = 0;
    do {
      const bytes = Buffer.from(await (await storage.storageFetchObject(key)).arrayBuffer());
      expect(bytes.equals(a) || bytes.equals(b)).toBe(true); reads++;
    } while (!finished);
    await writer;
    expect(reads).toBeGreaterThan(0);
    expect(await fs.readdir(root)).toEqual([key]);
  });
  it("lê Range/suffix/HEAD e rejeita intervalos inválidos", async () => {
    await storage.storagePut("film.mp4", "0123456789", "video/mp4", { unique: false });
    const response = await storage.storageFetchObject("film.mp4", { headers: { Range: "bytes=2-5" } });
    expect(response.status).toBe(206); expect(response.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await response.text()).toBe("2345");
    expect(await (await storage.storageFetchObject("film.mp4", { headers: { Range: "bytes=-3" } })).text()).toBe("789");
    const head = await storage.storageFetchObject("film.mp4", { method: "HEAD" });
    expect(head.body).toBeNull(); expect(head.headers.get("content-length")).toBe("10");
    for (const Range of ["bytes=99-", "bytes=2-1", "bytes=-0", "bytes=0-1,3-4", "invalid"]) expect((await storage.storageFetchObject("film.mp4", { headers: { Range } })).status).toBe(416);
  });
});
