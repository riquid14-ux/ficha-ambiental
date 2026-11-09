import express from "express";
import { createServer, request, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NORTHSTART_WELCOME_FILM_KEY } from "../shared/northstart-film";

const mocks = vi.hoisted(() => ({ object: vi.fn(), signed: vi.fn(), fetch: vi.fn() }));
vi.mock("./storage", () => ({
  storageFetchObject: mocks.object,
  storageGetSignedUrl: mocks.signed,
}));
import { isValidBrandVideoRange, registerBrandVideoRoutes } from "./brand-video";

let server: Server;
let port: number;
// Valid, one-frame 16x16 black MP4 generated offline; no original film or real data.
const syntheticFilm = Buffer.from(
  "AAAAIGZ0eXBpc29tAAACAGlzb21pc282aXNvMm1wNDEAAAL3bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAAAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAh50cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAG6bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAyAAAAAABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABZW1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAASVzdGJsAAAA2XN0c2QAAAAAAAAAAQAAAMltcDR2AAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABCkxhdmMgbXBlZzQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAAT2VzZHMAAAAAA4CAgD4AAQAEgICAMCARAAAAAAMNQAADDUAFgICAHgAAAbABAAABtYkTAAABAAAAASAAxI2IAM0AhAIUYwaAgIABAgAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAw1AAAMNQAAAABBzdHRzAAAAAAAAAAAAAAAQc3RzYwAAAAAAAAAAAAAAFHN0c3oAAAAAAAAAAAAAAAAAAAAQc3RjbwAAAAAAAAAAAAAAKG12ZXgAAAAgdHJleAAAAAAAAAABAAAAAQAAAAAAAAAAAAAAAAAAAD11ZHRhAAAANW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAACGlsc3QAAABwbW9vZgAAABBtZmhkAAAAAAAAAAEAAABYdHJhZgAAACR0ZmhkAAAAOQAAAAEAAAAAAAADFwAAAgAAAAASAQEAAAAAABR0ZmR0AQAAAAAAAAAAAAAAAAAAGHRydW4AAAAFAAAAAQAAAHgCAAAAAAAAGm1kYXQAAAGzABAHAAABthBgUYI9t+8AAABDbWZyYQAAACt0ZnJhAQAAAAAAAAEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAxcBAQEAAAAQbWZybwAAAAAAAABD",
  "base64"
);
function get(path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string; bytes: Buffer }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, headers, method }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(Buffer.from(chunk)));
      res.on("end", () => {
        const bytes = Buffer.concat(chunks);
        resolve({ status: res.statusCode || 0, headers: res.headers, body: bytes.toString(), bytes });
      });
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
  vi.resetAllMocks();
  mocks.object.mockImplementation(async () => new Response(new Uint8Array(syntheticFilm), { status: 200, headers: { "content-type": "video/mp4", "content-length": String(syntheticFilm.length) } }));
  mocks.fetch.mockRejectedValue(new Error("Unexpected direct network fetch in isolated test"));
  mocks.signed.mockRejectedValue(new Error("Unexpected legacy presign in isolated test"));
});

describe("North Start institutional video streaming", () => {
  it("streams the exact approved film without credentials, with safe cache and media headers", async () => {
    const res = await get(filmPath);
    expect(res.status).toBe(200);
    expect(res.bytes.equals(syntheticFilm)).toBe(true);
    expect(res.headers["content-type"]).toBe("video/mp4");
    expect(res.headers["accept-ranges"]).toBe("bytes");
    expect(res.headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toContain("public");
    expect(mocks.object).toHaveBeenCalledWith(NORTHSTART_WELCOME_FILM_KEY, {
      signal: expect.any(AbortSignal),
      headers: undefined,
    });
    expect(mocks.signed).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("denies any other branding, private document, external URL or traversal before storage", async () => {
    for (const key of ["branding/another-film.mp4", "leed/1/private.pdf", "rdcd-assets/1/evidence.mp4", "../private.mp4", "https://example.com/movie.mp4", ""]) {
      expect((await get(`/api/brand/video?key=${encodeURIComponent(key)}`)).status).toBe(404);
    }
    expect((await get(filmPath + "&key=branding/another-film.mp4")).status).toBe(404);
    expect(mocks.object).not.toHaveBeenCalled();
    expect(mocks.signed).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("forwards one validated Range and returns a correct partial response", async () => {
    mocks.object.mockResolvedValueOnce(new Response(new Uint8Array(syntheticFilm.subarray(0, 4)), { status: 206, headers: { "content-type": "video/mp4", "content-length": "4", "content-range": `bytes 0-3/${syntheticFilm.length}` } }));
    const res = await get(filmPath, { Range: "bytes=0-3" });
    expect(res.status).toBe(206);
    expect(res.headers["content-range"]).toBe(`bytes 0-3/${syntheticFilm.length}`);
    expect(res.bytes.equals(syntheticFilm.subarray(0, 4))).toBe(true);
    expect(mocks.object).toHaveBeenCalledWith(NORTHSTART_WELCOME_FILM_KEY, {
      signal: expect.any(AbortSignal),
      headers: { Range: "bytes=0-3" },
    });
  });

  it("supports open-ended and positive suffix ranges but rejects malformed/multiple/unsafe ones", () => {
    for (const range of ["bytes=0-", "bytes=10-30", "bytes=-30", "bytes=0-0"]) expect(isValidBrandVideoRange(range)).toBe(true);
    for (const range of ["bytes=-", "bytes=-0", "bytes=40-10", "bytes=0-1,3-4", "units=0-2", "bytes=9007199254740992-", "bytes=abc-3"]) expect(isValidBrandVideoRange(range)).toBe(false);
  });

  it("rejects malformed ranges before reading a storage object", async () => {
    expect((await get(filmPath, { Range: "bytes=0-3,10-15" })).status).toBe(416);
    expect(mocks.object).not.toHaveBeenCalled();
    expect(mocks.signed).not.toHaveBeenCalled();
  });

  it("does not stream HTML, PDFs, giant or malformed content lengths as approved video", async () => {
    for (const headers of [{ "content-type": "text/html" }, { "content-type": "application/pdf" }, { "content-type": "video/mp4", "content-length": "100000000" }, { "content-type": "video/mp4", "content-length": "abc" }]) {
      const upstream = new Response("not-film", { headers });
      const cancel = vi.spyOn(upstream.body!, "cancel");
      mocks.object.mockResolvedValueOnce(upstream);
      const res = await get(filmPath);
      expect(res.status).toBe(502);
      expect(res.body).not.toContain("not-film");
      expect(cancel).toHaveBeenCalledOnce();
    }
  });

  it("rejects a broken partial response and passes storage range rejection safely", async () => {
    mocks.object.mockResolvedValueOnce(new Response("film", { status: 206, headers: { "content-type": "video/mp4" } }));
    expect((await get(filmPath, { Range: "bytes=0-3" })).status).toBe(502);
    mocks.object.mockResolvedValueOnce(new Response(null, { status: 416 }));
    expect((await get(filmPath, { Range: "bytes=4000-" })).status).toBe(416);
  });

  it("does not expose signed URLs or provider errors", async () => {
    mocks.object.mockRejectedValueOnce(new Error("private provider credential https://approved-storage.invalid/signed-object"));
    const res = await get(filmPath);
    expect(res.status).toBe(502);
    expect(res.body).not.toContain("private provider credential");
    expect(res.body).not.toContain("approved-storage");
    mocks.object.mockResolvedValueOnce(new Response("provider details", { status: 403 }));
    const denied = await get(filmPath);
    expect(denied.status).toBe(502);
    expect(denied.body).not.toContain("provider details");
  });

  it("supports HEAD without sending the film body and cancels its upstream", async () => {
    const upstream = new Response(new Uint8Array(syntheticFilm), { headers: { "content-type": "video/mp4", "content-length": String(syntheticFilm.length) } });
    const cancel = vi.spyOn(upstream.body!, "cancel");
    mocks.object.mockResolvedValueOnce(upstream);
    const res = await get(filmPath, {}, "HEAD");
    expect(res.status).toBe(200);
    expect(res.body).toBe("");
    expect(res.headers["content-length"]).toBe(String(syntheticFilm.length));
    expect(cancel).toHaveBeenCalledOnce();
  });
});
