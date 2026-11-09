import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn(), signed: vi.fn(), fetch: vi.fn(), configs: [] as unknown[] }));
vi.mock("@aws-sdk/client-s3", () => {
  class Command { constructor(public input: unknown) {} }
  return { S3Client: class { constructor(config: unknown) { mocks.configs.push(config); } send = mocks.send; }, PutObjectCommand: Command, GetObjectCommand: Command, HeadObjectCommand: Command, DeleteObjectCommand: Command };
});
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: mocks.signed }));
vi.mock("./outbound-proxy", () => ({ outboundHttpsAgentFor: () => undefined }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); mocks.configs.length = 0; });
async function load(provider: string) {
  vi.stubEnv("STORAGE_PROVIDER", provider); vi.stubEnv("S3_BUCKET", "fixture-private"); vi.stubEnv("S3_REGION", "eu-west-1");
  vi.stubEnv("S3_ACCESS_KEY_ID", "synthetic-fixture"); vi.stubEnv("S3_SECRET_ACCESS_KEY", "synthetic-fixture");
  vi.stubEnv("BUILT_IN_FORGE_API_URL", "https://forge.invalid"); vi.stubEnv("BUILT_IN_FORGE_API_KEY", "synthetic-fixture");
  vi.stubGlobal("fetch", mocks.fetch); vi.resetModules(); return import("./storage");
}
describe("regressão remote providers sem rede", () => {
  it("mantém S3 put, presign, same-origin, exists e delete", async () => {
    const storage = await load("s3"); mocks.send.mockResolvedValue({}); mocks.signed.mockResolvedValue("https://s3.invalid/signed");
    expect(await storage.storagePut("private/test.txt", "fixture", "text/plain", { unique: false })).toEqual({ key: "private/test.txt", url: "/api/storage/object/private/test.txt" });
    expect(mocks.send.mock.calls[0][0].input).toMatchObject({ Bucket: "fixture-private", Key: "private/test.txt", ContentType: "text/plain" });
    expect(await storage.storageGetSignedUrl("private/test.txt")).toBe("https://s3.invalid/signed");
    expect(mocks.signed.mock.calls[0][2]).toEqual({ expiresIn: 60 });
    expect(await storage.storageExists("private/test.txt")).toBe(true);
    mocks.send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } }); expect(await storage.storageExists("private/missing.txt")).toBe(false);
    await storage.storageDelete("private/test.txt");
    const response = new Response("remote-fixture"); mocks.fetch.mockResolvedValue(response);
    const signal = new AbortController().signal;
    expect(await storage.storageFetchObject("private/test.txt", { signal })).toBe(response);
    expect(mocks.fetch).toHaveBeenCalledWith("https://s3.invalid/signed", { signal });
  });
  it("mantém Manus presign put/get e não inventa API delete", async () => {
    const storage = await load("manus");
    mocks.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://upload.invalid/object" }))).mockResolvedValueOnce(new Response(""));
    expect(await storage.storagePut("fixture.txt", "fixture", "text/plain", { unique: false })).toEqual({ key: "fixture.txt", url: "/api/storage/object/fixture.txt" });
    expect(String(mocks.fetch.mock.calls[0][0])).toContain("v1/storage/presign/put?path=fixture.txt");
    expect(mocks.fetch.mock.calls[1][1]).toMatchObject({ method: "PUT", headers: { "Content-Type": "text/plain" } });
    mocks.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://read.invalid/object" }))); expect(await storage.storageGetSignedUrl("fixture.txt")).toBe("https://read.invalid/object");
    await expect(storage.storageDelete("fixture.txt")).rejects.toThrow("não disponibiliza");
  });
});
