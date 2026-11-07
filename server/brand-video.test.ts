import express from "express";
import { createServer, request, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NORTHSTART_WELCOME_FILM_KEY } from "../shared/northstart-film";

const mocks = vi.hoisted(() => ({ signed: vi.fn(), fetch: vi.fn() }));
vi.mock("./storage", () => ({ storageGetSignedUrl: mocks.signed }));
import { isValidBrandVideoRange, registerBrandVideoRoutes } from "./brand-video";

let server: Server;
let port: number;
function get(path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, headers, method }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(Buffer.from(chunk)));
      res.on("end", () => resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on("error", reject);
    req.end();
  });
}
const filmPath = `/api/brand/video?key=${encodeURIComponent(NORTHSTART_WELCOME_FILM_KEY)}`;

beforeAll(async () => {
  const app = express();
  registerBrandVideoRoutes(app);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as { port: number }).port;
  vi.stubGlobal("fetch", mocks.fetch);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await new Promise<void>(resolve => server.close(() => resolve()));
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.signed.mockResolvedValue("https://approved-storage.invalid/login-film");
  mocks.fetch.mockImplementation(async () => new Response("film-bytes", { status: 200, headers: { "content-type": "video/mp4", "content-length": "10" } }));
});

describe("NorthStart institutional video streaming", () => {
  it("streams the exact approved film without credentials, with safe cache and media headers", async () => {
    const res = await get(filmPath);
    expect(res.status).toBe(200);
    expect(res.body).toBe("film-bytes");
    expect(res.headers["content-type"]).toBe("video/mp4");
    expect(res.headers["accept-ranges"]).toBe("bytes");
    expect(res.headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toContain("public");
    expect(mocks.signed).toHaveBeenCalledWith(NORTHSTART_WELCOME_FILM_KEY);
  });

  it("denies any other branding, private document, external URL or traversal before storage", async () => {
    for (const key of ["branding/another-film.mp4", "leed/1/private.pdf", "rdcd-assets/1/evidence.mp4", "../private.mp4", "https://example.com/movie.mp4", ""]) {
      expect((await get(`/api/brand/video?key=${encodeURIComponent(key)}`)).status).toBe(404);
    }
    expect((await get(filmPath + "&key=branding/another-film.mp4")).status).toBe(404);
    expect(mocks.signed).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("forwards one validated Range and returns a correct partial response", async () => {
    mocks.fetch.mockResolvedValueOnce(new Response("film", { status: 206, headers: { "content-type": "video/mp4", "content-length": "4", "content-range": "bytes 0-3/10" } }));
    const res = await get(filmPath, { Range: "bytes=0-3" });
    expect(res.status).toBe(206);
    expect(res.headers["content-range"]).toBe("bytes 0-3/10");
    expect(res.body).toBe("film");
    expect(mocks.fetch.mock.calls[0][1].headers).toEqual({ Range: "bytes=0-3" });
  });

  it("supports open-ended and positive suffix ranges but rejects malformed/multiple/unsafe ones", () => {
    for (const range of ["bytes=0-", "bytes=10-30", "bytes=-30", "bytes=0-0"]) expect(isValidBrandVideoRange(range)).toBe(true);
    for (const range of ["bytes=-", "bytes=-0", "bytes=40-10", "bytes=0-1,3-4", "units=0-2", "bytes=9007199254740992-", "bytes=abc-3"]) expect(isValidBrandVideoRange(range)).toBe(false);
  });

  it("rejects malformed ranges before obtaining a storage URL", async () => {
    expect((await get(filmPath, { Range: "bytes=0-3,10-15" })).status).toBe(416);
    expect(mocks.signed).not.toHaveBeenCalled();
  });

  it("does not stream HTML, PDFs, giant or malformed content lengths as approved video", async () => {
    for (const headers of [{ "content-type": "text/html" }, { "content-type": "application/pdf" }, { "content-type": "video/mp4", "content-length": "100000000" }, { "content-type": "video/mp4", "content-length": "abc" }]) {
      mocks.fetch.mockResolvedValueOnce(new Response("not-film", { headers }));
      const res = await get(filmPath);
      expect(res.status).toBe(502);
      expect(res.body).not.toContain("not-film");
    }
  });

  it("rejects a broken partial response and passes storage range rejection safely", async () => {
    mocks.fetch.mockResolvedValueOnce(new Response("film", { status: 206, headers: { "content-type": "video/mp4" } }));
    expect((await get(filmPath, { Range: "bytes=0-3" })).status).toBe(502);
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 416 }));
    expect((await get(filmPath, { Range: "bytes=4000-" })).status).toBe(416);
  });

  it("does not expose signed URLs or provider errors", async () => {
    mocks.signed.mockRejectedValueOnce(new Error("private provider credential"));
    const res = await get(filmPath);
    expect(res.status).toBe(502);
    expect(res.body).not.toContain("private provider credential");
    expect(res.body).not.toContain("approved-storage");
    mocks.fetch.mockResolvedValueOnce(new Response("provider details", { status: 403 }));
    expect((await get(filmPath)).status).toBe(502);
  });

  it("supports HEAD without sending the film body", async () => {
    const res = await get(filmPath, {}, "HEAD");
    expect(res.status).toBe(200);
    expect(res.body).toBe("");
    expect(res.headers["content-length"]).toBe("10");
  });
});
