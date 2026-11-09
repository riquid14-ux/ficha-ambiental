import { EventEmitter } from "node:events";
import type { Request } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ url: "redis://pga:test-only@localhost:16379/2" }));
vi.mock("./_core/env", () => ({ ENV: {
  cookieSecret: "synthetic-unit-test-secret",
  get valkeyUrl() { return fixture.url; },
} }));
vi.mock("./runtime-config", () => ({ isCorporateRuntime: () => true }));

class FakeRedis extends EventEmitter {
  static instances: FakeRedis[] = [];
  static startOffline = false;
  status = "wait";
  counters = new Map<string, number>();
  get = vi.fn(async (key: string) => String(this.counters.get(key) ?? 0));
  del = vi.fn(async (key: string) => { this.counters.delete(key); return 1; });
  ping = vi.fn(async () => "PONG");
  execError = false;
  execStall = false;
  connect = vi.fn(async () => {
    if (FakeRedis.startOffline) {
      this.status = "reconnecting";
      throw new Error("offline synthetic error");
    }
    this.status = "ready";
    this.emit("ready");
  });
  disconnect = vi.fn(() => { this.status = "end"; });
  constructor(readonly url: string, readonly options: Record<string, unknown>) {
    super();
    FakeRedis.instances.push(this);
  }
  multi() {
    let target = "";
    return {
      incr: (key: string) => { target = key; },
      expire: vi.fn(),
      exec: async () => {
        if (this.execStall) return new Promise<null>(() => {});
        if (this.execError) return [[new Error("NOPERM synthetic secret"), null]];
        this.counters.set(target, (this.counters.get(target) ?? 0) + 1);
        return [[null, this.counters.get(target)], [null, 1]];
      },
    };
  }
}
vi.mock("ioredis", () => ({ default: FakeRedis }));

const {
  assertAuthenticationAttemptAllowed: allowed,
  assertDistributedRateLimitReady: startup,
  clearAuthenticationFailures: clear,
  recordAuthenticationFailure: failure,
  resetAuthenticationRateLimitsForTest: reset,
} = await import("./auth-rate-limit");

const req = { headers: {}, ip: "192.0.2.3", socket: { remoteAddress: "192.0.2.3" } } as Request;
const otherReq = { ...req, ip: "192.0.2.4" } as Request;
const scope = "synthetic-password-scope";
const client = () => FakeRedis.instances.at(-1)!;

beforeEach(async () => {
  await reset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-09T12:00:00Z"));
  fixture.url = "redis://pga:test-only@localhost:16379/2";
  FakeRedis.instances = [];
  FakeRedis.startOffline = false;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(async () => {
  await reset();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("North Start: Valkey resiliente (simulação unitária explícita)", () => {
  it("arranca corporate com Valkey em baixo e não aguarda a reconexão nos pedidos", async () => {
    FakeRedis.startOffline = true;
    const starting = startup();
    await vi.advanceTimersByTimeAsync(200);
    await expect(starting).resolves.toBeUndefined();
    await expect(allowed(req, scope)).resolves.toBeUndefined();
    expect(client().get).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("o hook de arranque tem deadline de 200ms mesmo com PING pendurado", async () => {
    await startup();
    client().ping.mockImplementation(() => new Promise(() => {}));
    const checking = startup();
    await vi.advanceTimersByTimeAsync(200);
    await expect(checking).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("configura ACL URL sem TLS, fila offline false, sem reenvio e backoff até 5s", async () => {
    await startup();
    expect(client().url).toBe(fixture.url);
    expect(client().options).toMatchObject({
      commandTimeout: 200, connectTimeout: 200, maxRetriesPerRequest: 0,
      enableOfflineQueue: false, autoResendUnfulfilledCommands: false,
      disableClientInfo: true,
    });
    expect(client().options).not.toHaveProperty("tls");
    const retry = client().options.retryStrategy as (times: number) => number;
    expect([1, 2, 3, 4, 5, 6, 100].map(retry)).toEqual([250, 500, 1000, 2000, 4000, 5000, 5000]);
  });

  it("mantém 8 falhas locais por origem/âmbito e repõe a janela após 15min", async () => {
    FakeRedis.startOffline = true;
    for (let i = 0; i < 8; i++) await failure(req, scope);
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await expect(allowed(otherReq, scope)).resolves.toBeUndefined();
    await expect(allowed(req, "different-synthetic-scope")).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    await expect(allowed(req, scope)).resolves.toBeUndefined();
  });

  it("mantém a proteção local acumulada antes da queda e regressa à consulta partilhada", async () => {
    await startup();
    for (let i = 0; i < 7; i++) await failure(req, scope);
    const sameClient = client();
    sameClient.status = "reconnecting";
    await failure(req, scope);
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    sameClient.status = "ready";
    await allowed(otherReq, scope);
    expect(client()).toBe(sameClient);
    expect(FakeRedis.instances).toHaveLength(1);
    expect(sameClient.get).toHaveBeenCalled();
  });

  it("aplica também o contador partilhado recebido de outro nó", async () => {
    await startup();
    client().get.mockResolvedValue("8");
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("limita GET e MULTI pendurados a 200ms sem bloquear autenticação ou criar falhas falsas", async () => {
    await startup();
    client().get.mockImplementation(() => new Promise(() => {}));
    const reading = allowed(req, scope);
    await vi.advanceTimersByTimeAsync(200);
    await expect(reading).resolves.toBeUndefined();
    client().execStall = true;
    const writing = failure(req, scope);
    await vi.advanceTimersByTimeAsync(200);
    await expect(writing).resolves.toBeUndefined();
    client().status = "reconnecting";
    for (let i = 0; i < 7; i++) await failure(req, scope);
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("verifica erros por comando do MULTI e conserva proteção local", async () => {
    await startup();
    client().execError = true;
    for (let i = 0; i < 8; i++) await failure(req, scope);
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).not.toHaveBeenCalledWith(expect.stringContaining("synthetic secret"));
  });

  it("limpa o estado local mesmo se DEL falhar, sem bloquear um login bem sucedido", async () => {
    await startup();
    for (let i = 0; i < 8; i++) await failure(req, scope);
    client().del.mockRejectedValue(new Error("connection lost synthetic"));
    await expect(clear(req, scope)).resolves.toBeUndefined();
    client().status = "reconnecting";
    await expect(allowed(req, scope)).resolves.toBeUndefined();
  });

  it("avisa no máximo uma vez por minuto incluindo eventos e nunca divulga erros ou URL", async () => {
    FakeRedis.startOffline = true;
    await failure(req, scope);
    for (let i = 0; i < 10; i++) {
      client().emit("error", new Error(fixture.url));
      client().emit("close");
      await clear(req, scope);
      await allowed(req, scope);
    }
    expect(console.warn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_999);
    client().emit("error", new Error(fixture.url));
    expect(console.warn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    client().emit("error", new Error(fixture.url));
    expect(console.warn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(fixture.url);
  });

  it("aceita URL ausente ou inválida em arranque opcional e mantém os limites", async () => {
    fixture.url = "https://not-a-valkey-host.invalid";
    await expect(startup()).resolves.toBeUndefined();
    for (let i = 0; i < 8; i++) await failure(req, scope);
    await expect(allowed(req, scope)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(FakeRedis.instances).toHaveLength(0);
    await reset();
    fixture.url = "";
    await expect(startup()).resolves.toBeUndefined();
  });

  it("recria um cliente terminado em vez de o manter morto na cache", async () => {
    await startup();
    client().status = "end";
    await allowed(req, scope);
    expect(FakeRedis.instances).toHaveLength(2);
  });
});
