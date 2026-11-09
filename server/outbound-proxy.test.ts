import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import * as tls from "node:tls";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import axios from "axios";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { DEFAULT_NO_PROXY, initializeOutboundProxy, isOutboundProxyBypassed, outboundHttpsAgentFor, readOutboundProxyConfiguration, shutdownOutboundProxy } from "./outbound-proxy";

const listen = (server: http.Server | https.Server) => new Promise<number>(resolve => {
  server.listen(0, "127.0.0.1", () => resolve((server.address() as net.AddressInfo).port));
});
const close = (server: http.Server | https.Server) => new Promise<void>(resolve => server.close(() => resolve()));

describe("outbound proxy: real localhost-only forward proxy/TLS drill", () => {
  let origin: https.Server;
  let httpOrigin: http.Server;
  let proxy: http.Server;
  let originPort: number;
  let httpPort: number;
  let proxyPort: number;
  let certDirectory: string;
  const sockets = new Set<net.Socket>();
  const connects: string[] = [];
  const forwards: string[] = [];
  const originHeaders: http.IncomingHttpHeaders[] = [];
  let originalCAs: string[];

  beforeAll(async () => {
    certDirectory = mkdtempSync(join(tmpdir(), "north-start-egress-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=egress.test", "-addext", "subjectAltName=DNS:egress.test,DNS:localhost,IP:127.0.0.1", "-keyout", join(certDirectory, "key.pem"), "-out", join(certDirectory, "cert.pem")], { stdio: "ignore" });
    const certificate = readFileSync(join(certDirectory, "cert.pem"), "utf8");
    originalCAs = tls.getCACertificates("default");
    tls.setDefaultCACertificates([...originalCAs, certificate]);
    origin = https.createServer({ key: readFileSync(join(certDirectory, "key.pem")), cert: certificate }, (req, res) => {
      originHeaders.push(req.headers);
      if (req.url?.includes("list-type=2")) { res.setHeader("Content-Type", "application/xml"); res.end("<ListBucketResult><Name>fixture</Name><KeyCount>0</KeyCount><IsTruncated>false</IsTruncated></ListBucketResult>"); }
      else { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ fixture: "local-origin" })); }
    });
    httpOrigin = http.createServer((_req, res) => res.end("local-http-origin"));
    originPort = await listen(origin);
    httpPort = await listen(httpOrigin);
    proxy = http.createServer((req, res) => {
      forwards.push(req.url || "");
      const target = new URL(req.url!);
      if (target.hostname !== "egress.test" || Number(target.port) !== httpPort) { res.writeHead(403); res.end(); return; }
      const upstream = http.request({ hostname: "127.0.0.1", port: httpPort, path: target.pathname, method: req.method }, response => { res.writeHead(response.statusCode!); response.pipe(res); });
      upstream.on("error", () => { res.writeHead(502); res.end(); });
      req.pipe(upstream);
    });
    proxy.on("connect", (req, downstream, head) => {
      connects.push(req.url!);
      // Never resolve or contact a real hostname. Only the local fixture ports are allowed.
      const allowed = [`egress.test:${originPort}`, `127.0.0.1:${originPort}`, `egress.test:${httpPort}`];
      if (!allowed.includes(req.url!)) { downstream.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
      const upstream = net.connect({ host: "127.0.0.1", port: req.url!.endsWith(`:${httpPort}`) ? httpPort : originPort }, () => {
        downstream.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (head.length) upstream.write(head);
        downstream.pipe(upstream); upstream.pipe(downstream);
      });
      sockets.add(upstream);
      upstream.on("error", () => downstream.destroy());
      downstream.on("error", () => upstream.destroy());
    });
    [origin, httpOrigin, proxy].forEach(server => server.on("connection", socket => { sockets.add(socket); socket.on("close", () => sockets.delete(socket)); }));
    proxyPort = await listen(proxy);
  });

  beforeEach(async () => {
    await shutdownOutboundProxy();
    vi.stubEnv("HTTP_PROXY", ""); vi.stubEnv("http_proxy", "");
    vi.stubEnv("HTTPS_PROXY", `http://127.0.0.1:${proxyPort}`); vi.stubEnv("https_proxy", `http://127.0.0.1:${proxyPort}`);
    vi.stubEnv("NO_PROXY", ""); vi.stubEnv("no_proxy", "");
    connects.length = 0; forwards.length = 0; originHeaders.length = 0;
  });
  afterEach(async () => { await shutdownOutboundProxy(); vi.unstubAllEnvs(); });
  afterAll(async () => {
    await shutdownOutboundProxy();
    sockets.forEach(socket => socket.destroy());
    await Promise.all([close(proxy), close(origin), close(httpOrigin)]);
    tls.setDefaultCACertificates(originalCAs);
    rmSync(certDirectory, { recursive: true, force: true });
  });

  it("native Node fetch uses HTTPS CONNECT without NODE_USE_ENV_PROXY", async () => {
    vi.stubEnv("NODE_USE_ENV_PROXY", "0");
    const first = initializeOutboundProxy();
    expect(initializeOutboundProxy()).toBe(first);
    const response = await fetch(`https://egress.test:${originPort}/fetch`, { signal: AbortSignal.timeout(3000) });
    expect(await response.json()).toEqual({ fixture: "local-origin" });
    expect(connects).toEqual([`egress.test:${originPort}`]);
    console.info("DRILL fetch native HTTPS CONNECT: PASS; proxy tunnel observed; TLS verification enabled");
  });

  it("native fetch bypasses NO_PROXY loopback without reaching proxy", async () => {
    initializeOutboundProxy();
    const response = await fetch(`https://127.0.0.1:${originPort}/internal`, { signal: AbortSignal.timeout(3000) });
    expect(response.status).toBe(200); await response.body?.cancel();
    expect(connects).toEqual([]);
    console.info("DRILL fetch NO_PROXY 127.0.0.1: PASS; zero CONNECT/forward requests");
  });

  it("NO_PROXY exact hostname and port bypasses HTTPS while a different port does not match", async () => {
    vi.stubEnv("no_proxy", `localhost:${originPort}`);
    initializeOutboundProxy();
    const response = await fetch(`https://localhost:${originPort}/port-bypass`, { signal: AbortSignal.timeout(3000) });
    expect(response.status).toBe(200); await response.body?.cancel();
    expect(connects).toEqual([]);
    expect(isOutboundProxyBypassed(`https://localhost:${originPort + 1}`, `localhost:${originPort}`)).toBe(false);
  });

  it("Axios installed version respects HTTPS_PROXY via CONNECT and sends no proxy auth to origin", async () => {
    vi.stubEnv("https_proxy", `http://fixture:fixture-only@127.0.0.1:${proxyPort}`);
    initializeOutboundProxy();
    const response = await axios.create({ timeout: 3000 }).get(`https://egress.test:${originPort}/axios`);
    expect(response.data).toEqual({ fixture: "local-origin" });
    expect(connects).toEqual([`egress.test:${originPort}`]);
    expect(originHeaders[0]["proxy-authorization"]).toBeUndefined();
    console.info("DRILL Axios HTTPS env: PASS; CONNECT observed; Proxy-Authorization absent at TLS origin");
  });

  it("Axios NO_PROXY loopback is direct", async () => {
    initializeOutboundProxy();
    expect((await axios.get(`https://127.0.0.1:${originPort}/axios-internal`, { timeout: 3000 })).status).toBe(200);
    expect(connects).toEqual([]); expect(forwards).toEqual([]);
  });

  it("HTTP_PROXY applies to native fetch and Axios without changing HTTPS proxy", async () => {
    vi.stubEnv("http_proxy", `http://127.0.0.1:${proxyPort}`);
    initializeOutboundProxy();
    const response = await fetch(`http://egress.test:${httpPort}/http`, { signal: AbortSignal.timeout(3000) });
    expect(await response.text()).toBe("local-http-origin");
    expect((await axios.get(`http://egress.test:${httpPort}/axios-http`, { timeout: 3000 })).data).toBe("local-http-origin");
    expect(forwards).toContain(`http://egress.test:${httpPort}/http`);
    expect(forwards).toContain(`http://egress.test:${httpPort}/axios-http`);
  });

  it("AWS S3 SDK NodeHttpHandler uses the exported CONNECT helper", async () => {
    initializeOutboundProxy();
    const endpoint = `https://egress.test:${originPort}`;
    const client = new S3Client({ endpoint, region: "us-east-1", forcePathStyle: true, maxAttempts: 1, credentials: { accessKeyId: "LOCAL_FIXTURE_ONLY", secretAccessKey: "LOCAL_FIXTURE_ONLY" }, requestHandler: new NodeHttpHandler({ httpsAgent: outboundHttpsAgentFor(endpoint), connectionTimeout: 3000, requestTimeout: 3000 }) });
    try {
      const response = await client.send(new ListObjectsV2Command({ Bucket: "fixture" }));
      expect(response.KeyCount).toBe(0);
      expect(connects).toEqual([`egress.test:${originPort}`]);
      console.info("DRILL AWS SDK S3 + NodeHttpHandler httpsAgent: PASS; real CONNECT; fixture credentials only");
    } finally { client.destroy(); }
  });

  it("AWS helper bypasses NO_PROXY via an explicit direct HTTPS agent", async () => {
    initializeOutboundProxy();
    const agent = outboundHttpsAgentFor(`https://127.0.0.1:${originPort}`);
    expect(agent).toBe(outboundHttpsAgentFor(`https://127.0.0.1:${originPort}/other`));
    await new Promise<void>((resolve, reject) => {
      https.get(`https://127.0.0.1:${originPort}/aws-internal`, { agent, timeout: 3000 }, response => { response.resume(); response.on("end", resolve); }).on("error", reject);
    });
    expect(connects).toEqual([]);
  });

  it("unavailable proxy fails closed, never retries direct; internal NO_PROXY still works", async () => {
    vi.stubEnv("https_proxy", "http://127.0.0.1:1");
    initializeOutboundProxy();
    await expect(fetch(`https://egress.test:${originPort}/must-fail`, { signal: AbortSignal.timeout(1000) })).rejects.toThrow();
    expect(originHeaders).toHaveLength(0);
    const response = await fetch(`https://127.0.0.1:${originPort}/still-internal`, { signal: AbortSignal.timeout(1000) });
    expect(response.status).toBe(200); await response.body?.cancel();
    console.info("DRILL proxy down: PASS; outbound failed closed, internal NO_PROXY remained available");
  });

  it("no global HTTP/HTTPS/TCP agents are replaced (SMTP, SSH and DB not intercepted)", () => {
    const httpsAgent = https.globalAgent; const httpAgent = http.globalAgent;
    initializeOutboundProxy();
    expect(https.globalAgent).toBe(httpsAgent); expect(http.globalAgent).toBe(httpAgent);
    expect(() => outboundHttpsAgentFor("redis://127.0.0.1:6379")).toThrow("HTTPS");
    expect(() => outboundHttpsAgentFor("smtp://127.0.0.1:587")).toThrow("HTTPS");
  });
});

describe("proxy policy: pure configuration and bypass", () => {
  it("validates origin and redacts proxy credentials on error", () => {
    expect(() => readOutboundProxyConfiguration({ HTTPS_PROXY: "ftp://user:private@bad.invalid" })).toThrow("Invalid HTTPS_PROXY");
    expect(() => readOutboundProxyConfiguration({ HTTPS_PROXY: "http://proxy.invalid/path" })).toThrow("Invalid HTTPS_PROXY");
    expect(() => readOutboundProxyConfiguration({ NO_PROXY: "10.0.0.0/8" })).toThrow("not CIDR");
    expect(readOutboundProxyConfiguration({ HTTPS_PROXY: "http://upper.invalid:3128", https_proxy: "http://lower.invalid:3128", NO_PROXY: ".int.example" })).toEqual({ httpProxy: "", httpsProxy: "http://lower.invalid:3128/", noProxy: `${DEFAULT_NO_PROXY},.int.example` });
    expect(readOutboundProxyConfiguration({ HTTP_PROXY: "http://proxy.invalid:3128" }).httpsProxy).toBe("http://proxy.invalid:3128/");
    expect(readOutboundProxyConfiguration({})).toEqual({ httpProxy: "", httpsProxy: "", noProxy: DEFAULT_NO_PROXY });
  });
  it.each([
    ["https://db.int.example", ".int.example", true],
    ["https://int.example", ".int.example", true],
    ["https://int.example", "*.int.example", false],
    ["https://db.int.example", "*.int.example", true],
    ["https://evilint.example", ".int.example", false],
    ["https://outside.example:443", "*", true],
    ["https://outside.example:444", "*:443", false],
    ["https://[::1]:443", "[::1]:443", true],
    ["https://[::1]:444", "[::1]:443", false],
    ["https://[::1]", "::1", true],
    ["https://127.0.0.1:443", "127.0.0.1:443", true],
    ["https://UPPER.EXAMPLE.", "upper.example.", true],
  ])("bypass %s against %s is %s", (url, bypass, expected) => {
    expect(isOutboundProxyBypassed(url, bypass)).toBe(expected);
  });
});
