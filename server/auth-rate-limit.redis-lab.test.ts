import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { performance } from "node:perf_hooks";
import type { Request } from "express";
import { describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  url: "redis://pga-lab:pga-lab-only-not-production@127.0.0.1:16379/2",
  secret: "synthetic-lab-hash-secret-only",
  clients: [] as Array<{ status: string; options: Record<string, unknown>; get(key: string): Promise<string | null> }>,
}));
vi.mock("./_core/env", () => ({ ENV: { valkeyUrl: fixture.url, cookieSecret: fixture.secret } }));
vi.mock("./runtime-config", () => ({ isCorporateRuntime: () => true }));
vi.mock("ioredis", async importOriginal => {
  const original = await importOriginal<typeof import("ioredis")>();
  return { ...original, default: class ObservedRedis extends original.default {
    constructor(...args: ConstructorParameters<typeof original.default>) {
      super(...args);
      fixture.clients.push(this as unknown as (typeof fixture.clients)[number]);
    }
  } };
});

const enabled = process.env.RUN_VALKEY_REDIS_LAB === "1";
const req = { headers: {}, ip: "192.0.2.10", socket: { remoteAddress: "192.0.2.10" } } as Request;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(condition: () => boolean, label: string, timeout = 12_000) {
  const start = performance.now();
  while (!condition()) {
    if (performance.now() - start > timeout) throw new Error(`Timeout: ${label}`);
    await sleep(25);
  }
}
function key(scope: string) {
  return `stand:auth-attempt:${crypto.createHash("sha256").update(`${fixture.secret}:${scope}:${req.ip}`).digest("hex")}`;
}

describe.skipIf(!enabled)("North Start: drill real Redis 7 compatível, NÃO Valkey real", () => {
  it("arranque offline, partilha entre dois nós, queda e recuperação sem reset/cache/PM2", async () => {
    // Fail before connecting if this dedicated lab port belongs to someone else.
    await new Promise<void>((resolve, reject) => {
      const guard = net.createServer();
      guard.once("error", reject);
      guard.listen(16379, "127.0.0.1", () => guard.close(() => resolve()));
    });
    let server: ChildProcess | undefined;
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "north-start-valkey-lab-"));
    const passwordHash = crypto.createHash("sha256").update("pga-lab-only-not-production").digest("hex");
    const acl = path.join(folder, "users.acl");
    await fs.writeFile(acl,
      `user default off\nuser pga-lab on #${passwordHash} ~stand:auth-attempt:* -@all +ping +info +get +del +incr +expire +multi +exec +select\n`,
      { mode: 0o600 });
    const nodeA = await import("./auth-rate-limit");
    vi.resetModules();
    const nodeB = await import("./auth-rate-limit");
    const startServer = () => {
      const process = spawn("/usr/bin/redis-server", [
        "--bind", "127.0.0.1", "--port", "16379", "--save", "", "--appendonly", "no",
        "--protected-mode", "yes", "--aclfile", acl, "--dir", folder,
      ], { stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      process.stdout!.on("data", chunk => { output += String(chunk); });
      process.stderr!.on("data", chunk => { output += String(chunk); });
      process.once("exit", code => {
        if (code && code !== 0) console.error("Redis lab startup error:", output);
      });
      server = process;
    };
    const stopServer = async () => {
      const owned = server;
      server = undefined;
      if (!owned || owned.exitCode !== null) return;
      const exited = new Promise<void>(resolve => owned.once("exit", () => resolve()));
      owned.kill("SIGCONT");
      owned.kill("SIGTERM");
      await exited;
    };
    try {
      const beginning = performance.now();
      await nodeA.assertDistributedRateLimitReady();
      const elapsed = performance.now() - beginning;
      expect(elapsed).toBeLessThan(450);
      await nodeA.assertAuthenticationAttemptAllowed(req, "offline-first");
      console.info(`PASS arranque corporate offline: ${elapsed.toFixed(1)}ms; pedido permitido pelo limite local`);
      expect(fixture.clients).toHaveLength(1);
      const firstClient = fixture.clients[0];
      startServer();
      await waitFor(() => firstClient.status === "ready", "primeira recuperação");
      await nodeB.assertDistributedRateLimitReady();
      expect(fixture.clients).toHaveLength(2);
      await waitFor(() => fixture.clients[1].status === "ready", "nó B ready");
      const shared = "shared-before-restart";
      for (let i = 0; i < 4; i++) {
        await nodeA.recordAuthenticationFailure(req, shared);
        await nodeB.recordAuthenticationFailure(req, shared);
      }
      expect(await firstClient.get(key(shared))).toBe("8");
      await expect(nodeA.assertAuthenticationAttemptAllowed(req, shared)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      await expect(nodeB.assertAuthenticationAttemptAllowed(req, shared)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      expect(firstClient.options.username).toBe("pga-lab");
      expect(firstClient.options.db).toBe(2);
      expect(firstClient.options.tls).toBeUndefined();
      console.info("PASS ACL restritiva redis:// utilizador dedicado, DB2, sem TLS; 4+4 falhas bloqueiam ambos os nós");
      server!.kill("SIGSTOP");
      const stalledStart = performance.now();
      await nodeA.assertAuthenticationAttemptAllowed(req, "stalled-server-command");
      const stalledElapsed = performance.now() - stalledStart;
      expect(stalledElapsed).toBeGreaterThanOrEqual(150);
      expect(stalledElapsed).toBeLessThan(500);
      server!.kill("SIGCONT");
      await sleep(50);
      console.info(`PASS Redis sem resposta: GET cai para local após ${stalledElapsed.toFixed(1)}ms; sem 429 falso`);
      const fallback = "local-shadow-survives-outage";
      for (let i = 0; i < 7; i++) await nodeA.recordAuthenticationFailure(req, fallback);
      await stopServer();
      await waitFor(() => fixture.clients.every(client => client.status === "reconnecting"), "queda detetada");
      const outageStart = performance.now();
      await nodeA.assertAuthenticationAttemptAllowed(req, fallback);
      await nodeA.recordAuthenticationFailure(req, fallback);
      await expect(nodeA.assertAuthenticationAttemptAllowed(req, fallback)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      await nodeB.assertAuthenticationAttemptAllowed(req, fallback);
      await nodeA.clearAuthenticationFailures(req, "successful-login-during-outage");
      console.info(`PASS queda: proteção local prévia 7+1, isolamento por nó, pedidos não bloqueiam reconexão (${(performance.now() - outageStart).toFixed(1)}ms)`);
      const recoveryStart = performance.now();
      startServer();
      await waitFor(() => fixture.clients.every(client => client.status === "ready"), "regresso dos dois nós");
      const recovered = "shared-after-restart";
      for (let i = 0; i < 4; i++) {
        await nodeA.recordAuthenticationFailure(req, recovered);
        await nodeB.recordAuthenticationFailure(req, recovered);
      }
      expect(await firstClient.get(key(recovered))).toBe("8");
      await expect(nodeA.assertAuthenticationAttemptAllowed(req, recovered)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      await expect(nodeB.assertAuthenticationAttemptAllowed(req, recovered)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
      expect(fixture.clients).toHaveLength(2);
      expect(fixture.clients[0]).toBe(firstClient);
      console.info(`PASS cai/volta em ${(performance.now() - recoveryStart).toFixed(1)}ms: mesmos 2 clientes, zero reset e zero reinício PM2; partilha 4+4 reposta`);
      await nodeA.clearAuthenticationFailures(req, recovered);
      await nodeB.clearAuthenticationFailures(req, recovered);
      await expect(nodeA.assertAuthenticationAttemptAllowed(req, recovered)).resolves.toBeUndefined();
      await expect(nodeB.assertAuthenticationAttemptAllowed(req, recovered)).resolves.toBeUndefined();
      console.info("PASS clear saudável limpa os contadores; Redis temporário sem persistência será terminado");
    } finally {
      await nodeA.resetAuthenticationRateLimitsForTest();
      await nodeB.resetAuthenticationRateLimitsForTest();
      await stopServer();
      await fs.rm(folder, { recursive: true, force: true });
    }
  }, 30_000);
});
