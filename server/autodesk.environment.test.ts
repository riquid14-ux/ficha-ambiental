import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Express, Request, Response } from "express";

const config = vi.hoisted(() => ({
  adsClientId: "synthetic-client-id",
  adsClientSecret: "synthetic-client-secret",
  adsRedirectUri: "https://pga.example.invalid/api/autodesk/callback",
  isProduction: true,
}));
vi.mock("./_core/env", () => ({ ENV: config }));
vi.mock("./db", () => ({}));
vi.mock("./auth/session", () => ({ createLocalSessionToken: vi.fn() }));
vi.mock("./_core/cookies", () => ({ getSessionCookieOptions: () => ({ secure: true, httpOnly: true, sameSite: "none", path: "/" }) }));
import { registerAutodeskRoutes } from "./autodesk";

type Handler = (req: Request, res: Response) => unknown;
let routes: Map<string, Handler>;
let fetchMock: ReturnType<typeof vi.fn>;
function response() {
  const res = { status: vi.fn(), json: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn(), redirect: vi.fn() };
  for (const fn of Object.values(res)) fn.mockReturnValue(res);
  return res;
}
function request(overrides: Partial<Request> = {}) {
  return { query: {}, cookies: {}, hostname: "forged.example.invalid", headers: { host: "forged.example.invalid", "x-forwarded-host": "attacker.example.invalid" }, ...overrides } as Request;
}
async function invoke(path: string, req = request()) {
  const res = response();
  await routes.get(path)!(req, res as unknown as Response);
  return res;
}

beforeEach(() => {
  config.adsClientId = "synthetic-client-id";
  config.adsClientSecret = "synthetic-client-secret";
  config.adsRedirectUri = "https://pga.example.invalid/api/autodesk/callback";
  config.isProduction = true;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  routes = new Map();
  const app = { get: (path: string, handler: Handler) => routes.set(path, handler), post: (path: string, handler: Handler) => routes.set(path, handler) };
  registerAutodeskRoutes(app as unknown as Express);
});
afterEach(() => vi.unstubAllGlobals());

describe("Autodesk explicit environment configuration", () => {
  it.each(["", "   "])("fails login with clear JSON 503 when redirect is %j", async value => {
    config.adsRedirectUri = value;
    const res = await invoke("/api/autodesk/login");
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining("ADS_REDIRECT_URI") });
    expect(res.redirect).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not infer a localhost redirect in development", async () => {
    config.isProduction = false;
    config.adsRedirectUri = "";
    const res = await invoke("/api/autodesk/login", request({ hostname: "localhost", headers: { host: "localhost:3000" } }));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.redirect).not.toHaveBeenCalled();
  });
  it.each(["adsClientId", "adsClientSecret"] as const)("does not start OAuth without %s", async name => {
    config[name] = "";
    const res = await invoke("/api/autodesk/login");
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.redirect).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses only the configured callback despite forged host headers", async () => {
    const res = await invoke("/api/autodesk/login");
    const destination = new URL(res.redirect.mock.calls[0][0]);
    expect(destination.origin).toBe("https://developer.api.autodesk.com");
    expect(destination.searchParams.get("redirect_uri")).toBe(config.adsRedirectUri);
    expect(destination.searchParams.get("client_id")).toBe(config.adsClientId);
    expect(destination.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.cookie).toHaveBeenCalledWith("__Host-autodesk_oauth_state", destination.searchParams.get("state"), expect.objectContaining({ secure: true, httpOnly: true }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails callback before any token exchange when redirect is missing", async () => {
    config.adsRedirectUri = "";
    const res = await invoke("/api/autodesk/callback", request({ query: { code: "synthetic-code", state: "synthetic-state" }, cookies: { "__Host-autodesk_oauth_state": "synthetic-state" } }));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining("ADS_REDIRECT_URI") });
    expect(res.clearCookie).toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("keeps the state validation before callback configuration", async () => {
    config.adsRedirectUri = "";
    const res = await invoke("/api/autodesk/callback", request({ query: { code: "synthetic-code", state: "incorrect" }, cookies: { "__Host-autodesk_oauth_state": "expected" } }));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails callback before token exchange when the client secret is missing", async () => {
    config.adsClientSecret = "";
    const res = await invoke("/api/autodesk/callback", request({ query: { code: "synthetic-code", state: "synthetic-state" }, cookies: { "__Host-autodesk_oauth_state": "synthetic-state" } }));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses the same explicit redirect for a token exchange", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: "synthetic-token", expires_in: 3600 }) }).mockResolvedValueOnce({ ok: false });
    const res = await invoke("/api/autodesk/callback", request({ query: { code: "synthetic-code", state: "synthetic-state" }, cookies: { "__Host-autodesk_oauth_state": "synthetic-state" } }));
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("redirect_uri")).toBe(config.adsRedirectUri);
    expect(body.get("code")).toBe("synthetic-code");
    expect(res.redirect).toHaveBeenCalledWith("/dashboard");
  });
  it.each(["/api/autodesk/status", "/api/autodesk/health"])("reports unavailable OAuth when redirect is absent: %s", async path => {
    config.adsRedirectUri = "";
    const res = await invoke(path);
    const data = res.json.mock.calls[0][0];
    expect(data[path.endsWith("health") ? "adsConfigured" : "configured"]).toBe(false);
    expect(data).not.toHaveProperty("clientSecret");
    expect(data).not.toHaveProperty("clientId");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reports configured OAuth when all three values are present", async () => {
    const res = await invoke("/api/autodesk/status");
    expect(res.json).toHaveBeenCalledWith({ connected: false, configured: true });
  });
});
