import crypto from "node:crypto";
import type { Request } from "express";
import { TRPCError } from "@trpc/server";
import Redis from "ioredis";

import { ENV } from "./_core/env";
import { isCorporateRuntime } from "./runtime-config";

type AttemptBucket = { count: number; resetAt: number };

const ATTEMPTS = new Map<string, AttemptBucket>();
const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 8;
const VALKEY_TIMEOUT_MS = 200;
const WARNING_INTERVAL_MS = 60_000;
let valkey: Redis | null | undefined;
let lastWarningAt = Number.NEGATIVE_INFINITY;
let lastPruneAt = 0;

function clientAddress(req: Request) {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function keyFor(req: Request, scope: string) {
  const source = `${scope}:${clientAddress(req)}`;
  const digest = crypto
    .createHash("sha256")
    .update(`${ENV.cookieSecret}:${source}`)
    .digest("hex");
  // Keep the existing namespace so a release does not erase active limits.
  return `stand:auth-attempt:${digest}`;
}

function localBucket(key: string, now = Date.now()) {
  if (now - lastPruneAt >= WARNING_INTERVAL_MS) {
    ATTEMPTS.forEach((bucket, expiredKey) => {
      if (bucket.resetAt <= now) ATTEMPTS.delete(expiredKey);
    });
    lastPruneAt = now;
  }
  const existing = ATTEMPTS.get(key);
  if (!existing || existing.resetAt <= now) {
    const bucket = { count: 0, resetAt: now + WINDOW_SECONDS * 1000 };
    ATTEMPTS.set(key, bucket);
    return bucket;
  }
  return existing;
}

function warnLocalFallback() {
  const now = Date.now();
  if (now - lastWarningAt < WARNING_INTERVAL_MS) return;
  lastWarningAt = now;
  // Never log the URL, command arguments, raw errors, addresses or auth scopes.
  console.warn(
    "[AuthRateLimit] Valkey indisponível; proteção local por nó ativa. " +
      "Backoff de reconexão até 5 s; os limites globais devem ser compensados no WAF."
  );
}

/** Also bounds MULTI/EXEC and initial readiness, not just individual commands. */
async function withValkeyTimeout<T>(operation: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Valkey operation timed out")),
          VALKEY_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

function valkeyClient(): Redis | null {
  if (valkey && valkey.status === "end") valkey = undefined;
  if (valkey !== undefined) return valkey;
  if (!ENV.valkeyUrl) {
    valkey = null;
    return valkey;
  }
  try {
    const url = new URL(ENV.valkeyUrl);
    if (!["redis:", "rediss:"].includes(url.protocol) || !url.hostname) {
      throw new Error("Invalid Valkey URL");
    }
    // ioredis parses redis://user:password@host:port/db, including ACL users.
    valkey = new Redis(ENV.valkeyUrl, {
      lazyConnect: true,
      connectTimeout: VALKEY_TIMEOUT_MS,
      commandTimeout: VALKEY_TIMEOUT_MS,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      autoResendUnfulfilledCommands: false,
      disableClientInfo: true,
      retryStrategy: times =>
        Math.min(250 * 2 ** Math.min(Math.max(times - 1, 0), 5), 5000),
    });
    valkey.on("error", warnLocalFallback);
    valkey.on("close", warnLocalFallback);
    // Start in the background: requests never wait for a reconnect to finish.
    void valkey.connect().catch(warnLocalFallback);
    return valkey;
  } catch {
    valkey = null;
    warnLocalFallback();
    return null;
  }
}

function readyClient(): Redis | null {
  const client = valkeyClient();
  if (client?.status === "ready") return client;
  if (client || isCorporateRuntime()) warnLocalFallback();
  return null;
}

async function distributedGet(key: string): Promise<number | null> {
  const client = readyClient();
  if (!client) return null;
  try {
    const result = await withValkeyTimeout(client.get(key));
    const count = result === null ? 0 : Number(result);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new Error("Invalid Valkey counter");
    }
    return count;
  } catch {
    warnLocalFallback();
    return null;
  }
}

/** Shared limits when healthy; local shadow limits remain enforced on each node. */
export async function assertAuthenticationAttemptAllowed(
  req: Request,
  scope: string
) {
  const key = keyFor(req, scope);
  const bucket = localBucket(key);
  if (bucket.count >= MAX_FAILURES) {
    const seconds = Math.max(
      1,
      Math.ceil((bucket.resetAt - Date.now()) / 1000)
    );
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: `Demasiadas tentativas. Aguarde cerca de ${seconds} segundos.`,
    });
  }

  const count = await distributedGet(key);
  if (count !== null && count >= MAX_FAILURES) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Demasiadas tentativas. Aguarde cerca de 15 minutos.",
    });
  }
}

export async function recordAuthenticationFailure(req: Request, scope: string) {
  const key = keyFor(req, scope);
  // Count locally even when healthy, so an outage never resets the node's limit.
  localBucket(key).count += 1;
  const client = readyClient();
  if (!client) return;
  try {
    const pipeline = client.multi();
    pipeline.incr(key);
    pipeline.expire(key, WINDOW_SECONDS, "NX");
    const replies = await withValkeyTimeout(pipeline.exec());
    // MULTI may resolve with per-command errors (e.g. a restricted ACL).
    if (!replies || replies.some(([error]) => error !== null)) {
      throw new Error("Valkey transaction failed");
    }
  } catch {
    warnLocalFallback();
  }
}

export async function clearAuthenticationFailures(req: Request, scope: string) {
  const key = keyFor(req, scope);
  ATTEMPTS.delete(key);
  const client = readyClient();
  if (!client) return;
  try {
    await withValkeyTimeout(client.del(key));
  } catch {
    warnLocalFallback();
  }
}

/** Compatibility hook: this optional dependency must never gate HTTP startup. */
export async function assertDistributedRateLimitReady(): Promise<void> {
  const client = valkeyClient();
  if (!client) {
    if (isCorporateRuntime()) warnLocalFallback();
    return;
  }
  try {
    await withValkeyTimeout(
      (async () => {
        if (client.status !== "ready") {
          await new Promise<void>((resolve, reject) => {
            const ready = () => {
              cleanup();
              resolve();
            };
            const unavailable = () => {
              cleanup();
              reject(new Error("Valkey not ready"));
            };
            const cleanup = () => {
              clearTimeout(timer);
              client.off("ready", ready);
              client.off("error", unavailable);
              client.off("close", unavailable);
            };
            const timer = setTimeout(unavailable, VALKEY_TIMEOUT_MS);
            client.once("ready", ready);
            client.once("error", unavailable);
            client.once("close", unavailable);
          });
        }
        if ((await client.ping()) !== "PONG") {
          throw new Error("Valkey did not respond to PING");
        }
      })()
    );
  } catch {
    warnLocalFallback();
  }
}

export async function resetAuthenticationRateLimitsForTest() {
  ATTEMPTS.clear();
  lastWarningAt = Number.NEGATIVE_INFINITY;
  lastPruneAt = 0;
  // QUIT can wait on an unavailable server. Disconnect also cancels retries.
  if (valkey) {
    valkey.removeAllListeners();
    valkey.disconnect();
  }
  valkey = undefined;
}
