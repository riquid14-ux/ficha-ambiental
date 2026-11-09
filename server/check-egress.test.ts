import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import * as tls from "node:tls";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error Operational MJS intentionally runs without TypeScript/tsx in offline releases.
import { classifyDiagnosticStatus, diagnosticProxyConfiguration, diagnosticTargets, main, probeTarget } from "../ops/check-egress.mjs";

describe("egress diagnostic: connectivity is never authentication success", () => {
  afterEach(() => vi.restoreAllMocks());
  it.each([400, 401, 404, 405, 422])("HTTP %s means reachable, NOT authenticated", status => {
    const result = classifyDiagnosticStatus(status);
    expect(result.ok).toBe(true); expect(result.result).toBe("HTTP_REACHABLE");
    expect(result.detail).toContain("authentication NOT tested");
    expect(result.detail).toContain("not auth success");
  });
  it.each([403, 407, 302, 429, 500, 502])("HTTP %s is not a successful egress test", status => expect(classifyDiagnosticStatus(status).ok).toBe(false));
  it("requires a proxy and redacts malformed proxy secrets", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await main([], {})).toBe(2);
    expect(() => diagnosticProxyConfiguration({ HTTPS_PROXY: "http://fixture:DO_NOT_LOG@host/path" })).toThrow("Invalid HTTPS_PROXY");
    expect(await main([], { HTTPS_PROXY: "ftp://fixture:DO_NOT_LOG@bad" })).toBe(2);
    expect(JSON.stringify(error.mock.calls)).not.toContain("DO_NOT_LOG");
  });
  it("requires Azure on request and only includes GitHub when explicitly selected", () => {
    expect(diagnosticTargets({}, {}).some((target: { name: string }) => target.name.includes("GitHub"))).toBe(false);
    expect(diagnosticTargets({}, { github: true })).toHaveLength(5);
    expect(() => diagnosticTargets({}, { requireAzure: true })).toThrow("AZURE_OPENAI_ENDPOINT");
    expect(() => diagnosticTargets({ AZURE_OPENAI_ENDPOINT: "https://user:secret@bad.invalid" }, {})).toThrow("Invalid AZURE_OPENAI_ENDPOINT");
  });
  it("bounds timeouts and rejects unknown CLI arguments before network I/O", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await main(["--timeout-ms=0"], {})).toBe(2);
    expect(await main(["--timeout-ms=60001"], {})).toBe(2);
    expect(await main(["--unknown"], {})).toBe(2);
  });
  it("timeout returns safe error code and never logs remote error or secret URLs", async () => {
    const failedFetch = vi.fn().mockRejectedValue(Object.assign(new Error("DO_NOT_LOG token url and proxy password"), { cause: { code: "ECONNREFUSED" } }));
    const result = await probeTarget({ name: "fixture", url: "https://fixture.invalid" }, 100, failedFetch);
    expect(result.result).toBe("NETWORK_ERROR"); expect(result.code).toBe("ECONNREFUSED");
    expect(JSON.stringify(result)).not.toContain("DO_NOT_LOG");
  });
  it("Squid HTTP400 error page is never counted as origin reachability", async () => {
    const proxyResponse = vi.fn().mockResolvedValue(new Response("fixture proxy error", { status: 400, headers: { "x-squid-error": "ERR_INVALID_REQ" } }));
    const result = await probeTarget({ name: "fixture", url: "https://fixture.invalid" }, 100, proxyResponse);
    expect(result.ok).toBe(false); expect(result.result).toBe("PROXY_ERROR");
  });
});

describe("egress full CLI localhost CONNECT fixture for Graph, token, APS, Azure and GitHub", () => {
  let origin: https.Server;
  let proxy: http.Server;
  let originPort: number;
  let proxyPort: number;
  let directory: string;
  let originalCAs: string[];
  const sockets = new Set<net.Socket>();
  const tunnels: string[] = [];
  const requests: { method?: string; headers: http.IncomingHttpHeaders; body: string }[] = [];
  const domains = ["graph.microsoft.com", "login.microsoftonline.com", "developer.api.autodesk.com", "api.aps.autodesk.com", "fixture.openai.azure.com", "api.github.com"];
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), "north-start-diag-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=local-diagnostic", "-addext", `subjectAltName=${domains.map(domain => `DNS:${domain}`).join(",")}`, "-keyout", join(directory, "key.pem"), "-out", join(directory, "cert.pem")], { stdio: "ignore" });
    originalCAs = tls.getCACertificates("default");
    tls.setDefaultCACertificates([...originalCAs, readFileSync(join(directory, "cert.pem"), "utf8")]);
    origin = https.createServer({ key: readFileSync(join(directory, "key.pem")), cert: readFileSync(join(directory, "cert.pem")) }, (req, res) => {
      let body = ""; req.on("data", chunk => body += chunk); req.on("end", () => {
        requests.push({ method: req.method, headers: req.headers, body });
        res.writeHead(req.headers.host === "login.microsoftonline.com" ? 405 : req.headers.host === "api.github.com" || req.headers.host === "api.aps.autodesk.com" ? 200 : 401, { "Content-Type": "application/json" });
        res.end('{"fixture":"no real response data"}');
      });
    });
    originPort = await new Promise<number>(resolve => origin.listen(0, "127.0.0.1", () => resolve((origin.address() as net.AddressInfo).port)));
    proxy = http.createServer((_req, res) => { res.writeHead(403); res.end(); });
    proxy.on("connect", (req, downstream, head) => {
      if (!domains.map(domain => `${domain}:443`).includes(req.url!)) { downstream.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
      tunnels.push(req.url!);
      // These production-looking domains are NEVER resolved: all tunnels end on loopback.
      const upstream = net.connect({ host: "127.0.0.1", port: originPort }, () => {
        downstream.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (head.length) upstream.write(head);
        downstream.pipe(upstream); upstream.pipe(downstream);
      });
      sockets.add(upstream); upstream.on("error", () => downstream.destroy()); downstream.on("error", () => upstream.destroy());
    });
    [origin, proxy].forEach(server => server.on("connection", socket => { sockets.add(socket); socket.on("close", () => sockets.delete(socket)); }));
    proxyPort = await new Promise<number>(resolve => proxy.listen(0, "127.0.0.1", () => resolve((proxy.address() as net.AddressInfo).port)));
  });
  afterAll(async () => {
    sockets.forEach(socket => socket.destroy());
    await Promise.all([new Promise<void>(resolve => proxy.close(() => resolve())), new Promise<void>(resolve => origin.close(() => resolve()))]);
    tls.setDefaultCACertificates(originalCAs); rmSync(directory, { recursive: true, force: true });
  });
  it("all 6 targets go through local proxy, credentials are never read/sent and 401 is not auth success", async () => {
    const output = vi.spyOn(console, "log").mockImplementation(() => {});
    let logs: string;
    try {
      const result = await main(["--github", "--require-azure", "--timeout-ms=3000"], { HTTPS_PROXY: `http://127.0.0.1:${proxyPort}`, AZURE_OPENAI_ENDPOINT: "https://fixture.openai.azure.com", AZURE_OPENAI_API_KEY: "DO_NOT_SEND", SHAREPOINT_CLIENT_SECRET: "DO_NOT_SEND", ADS_CLIENT_SECRET: "DO_NOT_SEND", GITHUB_TOKEN: "DO_NOT_SEND" });
      expect(result).toBe(0);
      expect(tunnels).toEqual(domains.map(domain => `${domain}:443`));
      expect(requests).toHaveLength(6);
      requests.forEach(request => { expect(request.method).toBe("GET"); expect(request.body).toBe(""); expect(request.headers.authorization).toBeUndefined(); expect(request.headers["api-key"]).toBeUndefined(); });
      logs = output.mock.calls.map(call => call.join(" ")).join("\n");
      expect(logs).toContain("PASS_CONNECTIVITY_ONLY"); expect(logs).toContain("authentication NOT tested"); expect(logs).not.toContain("DO_NOT_SEND");
      expect(logs).not.toContain("fixture.openai.azure.com");
    } finally { output.mockRestore(); }
    console.info("DRILL check-egress full CLI: PASS; 6 local CONNECT tunnels for Graph, Microsoft token, APS token/API, Azure, optional GitHub; TLS verified; no credentials sent; 401 NOT auth success");
  });
  it("offline-ready MJS executes as a real child Node CLI without tsx/build or inherited secrets", async () => {
    tunnels.length = 0; requests.length = 0;
    const { stdout, stderr } = await promisify(execFile)(process.execPath, ["ops/check-egress.mjs", "--github", "--require-azure", "--timeout-ms=3000"], {
      cwd: process.cwd(), timeout: 15000,
      env: { PATH: process.env.PATH, HTTPS_PROXY: `http://127.0.0.1:${proxyPort}`, NO_PROXY: "localhost,127.0.0.1,::1", NODE_USE_ENV_PROXY: "0", NODE_EXTRA_CA_CERTS: join(directory, "cert.pem"), AZURE_OPENAI_ENDPOINT: "https://fixture.openai.azure.com" },
    });
    expect(stderr).toBe(""); expect(stdout).toContain("PASS_CONNECTIVITY_ONLY");
    expect(tunnels).toEqual(domains.map(domain => `${domain}:443`));
    requests.forEach(request => { expect(request.body).toBe(""); expect(request.headers.authorization).toBeUndefined(); expect(request.headers["api-key"]).toBeUndefined(); });
    console.info("DRILL real node ops/check-egress.mjs child CLI: PASS; six local tunnels; clean fixture env; no build/tsx needed");
  });
  it("real timeout against a nonresponding local HTTP endpoint stays bounded", async () => {
    const hanging = http.createServer(() => {});
    const localSockets = new Set<net.Socket>();
    hanging.on("connection", socket => localSockets.add(socket));
    const port = await new Promise<number>(resolve => hanging.listen(0, "127.0.0.1", () => resolve((hanging.address() as net.AddressInfo).port)));
    try {
      const result = await probeTarget({ name: "local-timeout", url: `http://127.0.0.1:${port}/` }, 100);
      expect(result.ok).toBe(false); expect(result.result).toBe("NETWORK_ERROR"); expect(result.elapsedMs).toBeLessThan(2000);
    } finally { localSockets.forEach(socket => socket.destroy()); await new Promise<void>(resolve => hanging.close(() => resolve())); }
  });
});
