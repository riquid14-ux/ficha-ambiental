import { Agent as HttpsAgent } from "node:https";
import { HttpsProxyAgent } from "https-proxy-agent";
import { EnvHttpProxyAgent, getGlobalDispatcher, setGlobalDispatcher, type Dispatcher } from "undici";

/** Only HTTP(S) clients use this module. Never install a global TCP/SMTP agent. */
export const DEFAULT_NO_PROXY = "localhost,127.0.0.1,::1";
export type OutboundProxyConfiguration = { httpProxy: string; httpsProxy: string; noProxy: string };

function validatedProxy(value: string, variable: string): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.search || url.hash || url.pathname !== "/") throw new Error();
    return url.href;
  } catch {
    // Do not include the value: proxy URLs can contain credentials.
    throw new Error(`Invalid ${variable}: expected an HTTP(S) proxy origin`);
  }
}

/** Lowercase precedes uppercase, consistently with Undici and Axios. Snapshot at startup. */
export function readOutboundProxyConfiguration(env: NodeJS.ProcessEnv = process.env): OutboundProxyConfiguration {
  const httpProxy = validatedProxy((env.http_proxy ?? env.HTTP_PROXY ?? "").trim(), "HTTP_PROXY");
  const httpsProxy = validatedProxy((env.https_proxy ?? env.HTTPS_PROXY ?? "").trim(), "HTTPS_PROXY") || httpProxy;
  const configuredBypass = (env.no_proxy ?? env.NO_PROXY ?? "").trim();
  // CIDR is not supported by EnvHttpProxyAgent. Reject rather than silently proxy internal IPs.
  if (configuredBypass.includes("/")) throw new Error("NO_PROXY must use hosts, suffixes or explicit IPs, not CIDR ranges");
  return { httpProxy, httpsProxy, noProxy: [DEFAULT_NO_PROXY, configuredBypass].filter(Boolean).join(",") };
}

/** Matches EnvHttpProxyAgent 8: host/suffix, *.subdomains, optional port, IPv6 and *. */
export function isOutboundProxyBypassed(url: string | URL, noProxy: string): boolean {
  const target = new URL(url);
  const hostname = target.hostname.replace(/^\[(.+)\]$/, "$1").replace(/\.$/, "").toLowerCase();
  const port = Number(target.port) || (target.protocol === "https:" ? 443 : 80);
  return noProxy.split(/[,\s]+/).some(entry => {
    if (!entry) return false;
    const bracketed = entry.match(/^\[(.+)\]:(\d+)$/);
    const hostPort = (entry.match(/:/g) || []).length === 1 ? entry.match(/^(.+):(\d+)$/) : null;
    const parsed = bracketed || hostPort;
    if (parsed && Number(parsed[2]) !== port) return false;
    const host = (parsed ? parsed[1] : entry).replace(/^\[(.+)\]$/, "$1").replace(/^\*?\./, "").replace(/\.$/, "").toLowerCase();
    if (host === "*") return true;
    return (!entry.startsWith("*") && hostname === host) || hostname.endsWith(`.${host}`);
  });
}

let dispatcher: EnvHttpProxyAgent | undefined;
let previousDispatcher: Dispatcher | undefined;
let configuration: OutboundProxyConfiguration | undefined;
let directHttpsAgent: HttpsAgent | undefined;
const httpsProxyAgents = new Map<string, HttpsAgent>();

/** Call once after dotenv/config, before the first external request. No network I/O. */
export function initializeOutboundProxy(): EnvHttpProxyAgent {
  if (dispatcher) return dispatcher;
  const config = readOutboundProxyConfiguration();
  const agent = new EnvHttpProxyAgent({ ...config, connectTimeout: 10_000 });
  // Axios resolves environment variables independently. Keep the same precedence/bypass.
  process.env.http_proxy = process.env.HTTP_PROXY = config.httpProxy;
  process.env.https_proxy = process.env.HTTPS_PROXY = config.httpsProxy;
  process.env.no_proxy = process.env.NO_PROXY = config.noProxy;
  configuration = config;
  previousDispatcher = getGlobalDispatcher();
  dispatcher = agent;
  setGlobalDispatcher(agent); // Also governs Node 22's built-in fetch, not just undici.fetch.
  return agent;
}

/**
 * AWS SDK v3 NodeHttpHandler({ httpsAgent: outboundHttpsAgentFor(endpoint) }).
 * Pass the actual HTTPS endpoint (or regional S3 origin), never SMTP/SSH/DB URLs.
 * A dedicated direct agent makes NO_PROXY bypass explicit even with native env proxy enabled.
 * The caller must recreate its SDK client if it changes the endpoint at runtime.
 */
export function outboundHttpsAgentFor(url: string | URL): HttpsAgent {
  const target = new URL(url);
  if (target.protocol !== "https:") throw new Error("outboundHttpsAgentFor requires an HTTPS endpoint");
  const config = configuration ?? readOutboundProxyConfiguration();
  if (!config.httpsProxy || isOutboundProxyBypassed(target, config.noProxy)) {
    return directHttpsAgent ??= new HttpsAgent({ keepAlive: true, maxSockets: 50 });
  }
  let agent = httpsProxyAgents.get(config.httpsProxy);
  if (!agent) {
    agent = new HttpsProxyAgent(config.httpsProxy, { keepAlive: true, maxSockets: 50 });
    httpsProxyAgents.set(config.httpsProxy, agent);
  }
  return agent;
}

/** Optional graceful shutdown/test cleanup; do not call between requests. */
export async function shutdownOutboundProxy(): Promise<void> {
  const current = dispatcher;
  if (current && getGlobalDispatcher() === current && previousDispatcher) setGlobalDispatcher(previousDispatcher);
  dispatcher = undefined;
  previousDispatcher = undefined;
  configuration = undefined;
  httpsProxyAgents.forEach(agent => agent.destroy());
  httpsProxyAgents.clear();
  directHttpsAgent?.destroy();
  directHttpsAgent = undefined;
  await current?.destroy();
}
