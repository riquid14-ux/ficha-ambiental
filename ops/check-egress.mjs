#!/usr/bin/env node
/** Connectivity only: never loads .env, submits client secrets, obtains tokens or sends AI prompts. */
import { EnvHttpProxyAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { pathToFileURL } from "node:url";

const DEFAULT_NO_PROXY = "localhost,127.0.0.1,::1";

export function diagnosticProxyConfiguration(env = process.env) {
  function proxy(value, name) {
    if (!value?.trim()) return "";
    try {
      const url = new URL(value.trim());
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.pathname !== "/" || url.search || url.hash) throw new Error();
      return url.href;
    } catch { throw new Error(`Invalid ${name}: expected HTTP(S) proxy origin`); }
  }
  const httpProxy = proxy(env.http_proxy ?? env.HTTP_PROXY, "HTTP_PROXY");
  const httpsProxy = proxy(env.https_proxy ?? env.HTTPS_PROXY, "HTTPS_PROXY") || httpProxy;
  const configuredBypass = (env.no_proxy ?? env.NO_PROXY ?? "").trim();
  if (configuredBypass.includes("/")) throw new Error("NO_PROXY must use hosts, suffixes or explicit IPs, not CIDR ranges");
  if (!httpsProxy) throw new Error("HTTPS_PROXY is required: refusing a direct Internet diagnostic");
  return { httpProxy, httpsProxy, noProxy: [DEFAULT_NO_PROXY, configuredBypass].filter(Boolean).join(",") };
}

export function diagnosticTargets(env = process.env, { github = false, requireAzure = false } = {}) {
  const targets = [
    { name: "Microsoft Graph", url: "https://graph.microsoft.com/v1.0/me" },
    { name: "Microsoft token endpoint", url: "https://login.microsoftonline.com/common/oauth2/v2.0/token" },
    { name: "APS token endpoint", url: "https://developer.api.autodesk.com/authentication/v2/token" },
    { name: "APS API", url: "https://api.aps.autodesk.com/" },
  ];
  if (env.AZURE_OPENAI_ENDPOINT) {
    try {
      const origin = new URL(env.AZURE_OPENAI_ENDPOINT);
      if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash || origin.port) throw new Error();
      const url = new URL("/openai/models", origin);
      url.searchParams.set("api-version", env.AZURE_OPENAI_API_VERSION || "2024-10-21");
      targets.push({ name: "Azure OpenAI", url: url.href });
    } catch { throw new Error("Invalid AZURE_OPENAI_ENDPOINT: expected HTTPS resource origin"); }
  } else if (requireAzure) throw new Error("AZURE_OPENAI_ENDPOINT is required by --require-azure");
  if (github) targets.push({ name: "GitHub API (optional)", url: "https://api.github.com/" });
  return targets;
}

export function classifyDiagnosticStatus(status) {
  if (status >= 200 && status < 300) return { ok: true, result: "HTTP_OK", detail: "HTTP response received; authentication NOT tested" };
  if ([400, 401, 404, 405, 422].includes(status)) return { ok: true, result: "HTTP_REACHABLE", detail: "Endpoint responded to credential-free probe; authentication NOT tested (not auth success)" };
  if (status === 407) return { ok: false, result: "PROXY_AUTH_REQUIRED", detail: "Proxy authentication failed or missing" };
  if (status === 403) return { ok: false, result: "DENIED", detail: "Origin, WAF or proxy may deny access; connectivity not conclusively validated" };
  if (status >= 300 && status < 400) return { ok: false, result: "REDIRECT", detail: "Redirect not followed; allowlist and destination need review" };
  return { ok: false, result: "HTTP_ERROR", detail: "Unexpected HTTP status; investigate origin/proxy" };
}

function safeErrorCode(error) {
  const code = error?.cause?.code || error?.code || error?.name || "NETWORK_ERROR";
  return /^[A-Z0-9_]+$/i.test(String(code)) ? String(code) : "NETWORK_ERROR";
}

export async function probeTarget(target, timeoutMs, fetchImpl = globalThis.fetch) {
  const started = Date.now();
  try {
    const response = await fetchImpl(target.url, {
      method: "GET", redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: "application/json", "User-Agent": "North-Start-egress-check/1.0" },
    });
    // No response bodies are logged; they may contain identifiers. Free sockets explicitly.
    await response.body?.cancel();
    if (response.headers.has("x-squid-error") || response.headers.has("proxy-authenticate")) {
      return { target: target.name, status: response.status, elapsedMs: Date.now() - started, ok: false, result: "PROXY_ERROR", detail: "Proxy error response is not evidence that the origin is reachable" };
    }
    return { target: target.name, status: response.status, elapsedMs: Date.now() - started, ...classifyDiagnosticStatus(response.status) };
  } catch (error) {
    return { target: target.name, ok: false, result: "NETWORK_ERROR", code: safeErrorCode(error), elapsedMs: Date.now() - started, detail: "DNS, CONNECT, TLS or timeout failed; no direct retry" };
  }
}

export async function main(args = process.argv.slice(2), env = process.env) {
  if (args.includes("--help")) {
    console.log("Usage: node ops/check-egress.mjs [--github] [--require-azure] [--timeout-ms=10000]\nReads existing environment only. Requires HTTPS_PROXY; no credentials sent. NO_PROXY applies. Auth is NOT tested.");
    return 0;
  }
  const timeoutArg = args.find(arg => arg.startsWith("--timeout-ms="));
  const timeoutMs = Number(timeoutArg?.slice("--timeout-ms=".length) ?? env.EGRESS_TIMEOUT_MS ?? 10_000);
  const unknown = args.filter(arg => !["--github", "--require-azure"].includes(arg) && !arg.startsWith("--timeout-ms="));
  if (unknown.length || !Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60_000) {
    console.error(JSON.stringify({ result: "CONFIG_ERROR", detail: "Unknown argument or invalid timeout: integer 100..60000 ms" }));
    return 2;
  }
  let agent;
  const previousDispatcher = getGlobalDispatcher();
  try {
    const config = diagnosticProxyConfiguration(env);
    const targets = diagnosticTargets(env, { github: args.includes("--github"), requireAzure: args.includes("--require-azure") });
    agent = new EnvHttpProxyAgent({ ...config, connectTimeout: timeoutMs });
    setGlobalDispatcher(agent);
    console.log(JSON.stringify({ result: "START", timeoutMs, targets: targets.length, detail: "HTTPS_PROXY configured; NO_PROXY applies; no credentials sent; authentication NOT tested" }));
    if (!env.AZURE_OPENAI_ENDPOINT) console.log(JSON.stringify({ target: "Azure OpenAI", result: "SKIPPED", detail: "AZURE_OPENAI_ENDPOINT not configured; use --require-azure for mandatory validation" }));
    let failed = false;
    // A fixed small list, sequential and bounded; no retry, no redirects, no external auth.
    for (const target of targets) {
      const result = await probeTarget(target, timeoutMs);
      console.log(JSON.stringify(result));
      failed ||= !result.ok;
    }
    console.log(JSON.stringify({ result: failed ? "FAIL" : "PASS_CONNECTIVITY_ONLY", detail: "This is NOT an integration/authentication acceptance test" }));
    return failed ? 1 : 0;
  } catch (error) {
    // Messages here are our own static configuration errors, never remote error text/URLs.
    const message = String(error?.message || "");
    const detail = /^(Invalid (HTTP|HTTPS)_PROXY:|Invalid AZURE_OPENAI_ENDPOINT:|HTTPS_PROXY is required:|AZURE_OPENAI_ENDPOINT is required by|NO_PROXY must use)/.test(message) ? message : "Proxy initialization failed";
    console.error(JSON.stringify({ result: "CONFIG_ERROR", detail }));
    return 2;
  } finally {
    if (agent && getGlobalDispatcher() === agent) setGlobalDispatcher(previousDispatcher);
    await agent?.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
