import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import type { Pool } from "mysql2/promise";
import {
  DATABASE_RETRY_DELAY_MS, databasePoolOptions, isDatabaseConnectionError,
  isReplayableDatabaseRead, manageDatabasePool,
} from "./database-retry";
import { companies } from "../drizzle/schema";

const failure = (code: string) => Object.assign(new Error("synthetic_driver_failure"), { code });
function fakePool() {
  const connection = {
    query: vi.fn().mockResolvedValue([[{ ok: 1 }], []]),
    release: vi.fn(), destroy: vi.fn(),
  };
  const raw = {
    query: vi.fn().mockResolvedValue([[], []]),
    execute: vi.fn().mockResolvedValue([[], []]),
    getConnection: vi.fn().mockResolvedValue(connection),
    end: vi.fn().mockResolvedValue(undefined),
  };
  return { raw, connection, managed: manageDatabasePool(raw as unknown as Pool) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function settleTimer<T>(operation: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(DATABASE_RETRY_DELAY_MS);
  return operation;
}

describe("database pool settings", () => {
  it("defaults to ten connections per process, active idle sweeping and keepalive", () => {
    expect(databasePoolOptions("mysql://lab:synthetic@127.0.0.1/lab", {})).toMatchObject({
      connectionLimit: 10, maxIdle: 5, idleTimeout: 60_000, enableKeepAlive: true,
      keepAliveInitialDelay: 10_000, connectTimeout: 5_000, queueLimit: 100, multipleStatements: false,
    });
  });
  it("allows configured pool size/timeouts, including a one-slot pool", () => {
    expect(databasePoolOptions("mysql://localhost/lab", {
      DB_POOL_SIZE: "1", DB_POOL_IDLE_TIMEOUT_MS: "200", DB_POOL_KEEPALIVE_DELAY_MS: "0",
      DB_POOL_CONNECT_TIMEOUT_MS: "300",
    })).toMatchObject({ connectionLimit: 1, maxIdle: 0, idleTimeout: 200, keepAliveInitialDelay: 0, connectTimeout: 300 });
  });
  it.each(["0", "-1", "1.5", "NaN", "Infinity", "9007199254740993"])("rejects unbounded or invalid DB_POOL_SIZE=%s", value => {
    expect(() => databasePoolOptions("mysql://localhost/lab", { DB_POOL_SIZE: value })).toThrow("DB_POOL_SIZE");
  });
  it("does not allow URL options to override zero/false safety settings", () => {
    const options = databasePoolOptions("mysql://localhost/lab?connectionLimit=0&maxIdle=99&multipleStatements=true&keepAliveInitialDelay=88&charset=utf8mb4", {
      DB_POOL_SIZE: "1", DB_POOL_KEEPALIVE_DELAY_MS: "0",
    });
    expect(options).toMatchObject({ connectionLimit: 1, maxIdle: 0, multipleStatements: false, keepAliveInitialDelay: 0 });
    expect(options.uri).not.toMatch(/connectionLimit|maxIdle|multipleStatements|keepAliveInitialDelay/);
    expect(options.uri).toContain("charset=utf8mb4");
  });
  it("reports invalid URLs without echoing credentials", () => {
    expect(() => databasePoolOptions("postgres://lab:must-not-appear@localhost/lab", {})).toThrow("expected a mysql:// URL");
  });
});

describe("safe connection retry", () => {
  it.each(["ECONNRESET", "PROTOCOL_CONNECTION_LOST", "ECONNREFUSED", "EPIPE", "ETIMEDOUT"])("replays an autonomous read once after 1500ms on %s", async code => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValueOnce(failure(code)).mockResolvedValueOnce([[{ ok: 1 }], []]);
    const pending = managed.pool.query("SELECT 1");
    await vi.advanceTimersByTimeAsync(1499);
    expect(raw.query).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual([[{ ok: 1 }], []]);
    expect(raw.query).toHaveBeenCalledTimes(2);
  });
  it("unwraps a Drizzle cause but never matches SQL/error message text", () => {
    expect(isDatabaseConnectionError(new Error("query_failed", { cause: failure("ECONNRESET") }))).toBe(true);
    expect(isDatabaseConnectionError(new Error("ECONNRESET"))).toBe(false);
    const cycle: { cause?: unknown } = {};
    cycle.cause = cycle;
    expect(isDatabaseConnectionError(cycle)).toBe(false);
  });
  it("does not replay SQL validation/constraint/deadlock errors", async () => {
    for (const code of ["ER_DUP_ENTRY", "ER_PARSE_ERROR", "ER_LOCK_DEADLOCK", "ER_ACCESS_DENIED_ERROR"]) {
      const { raw, managed } = fakePool();
      const error = failure(code);
      raw.query.mockRejectedValue(error);
      await expect(managed.pool.query("SELECT 1")).rejects.toBe(error);
      expect(raw.query).toHaveBeenCalledTimes(1);
    }
  });
  it("stops at two attempts, even if the second also fails", async () => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValue(failure("ECONNREFUSED"));
    const outcome = managed.read("SELECT 1").catch(error => error);
    expect(await settleTimer(outcome)).toMatchObject({ code: "ECONNREFUSED" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(raw.query).toHaveBeenCalledTimes(2);
  });
  it.each(["INSERT INTO x VALUES (1)", "UPDATE x SET n=n+1", "DELETE FROM x", "COMMIT", "ROLLBACK"])("executes an unapproved statement once: %s", async statement => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValue(failure("ECONNRESET"));
    await expect(managed.pool.query(statement)).rejects.toMatchObject({ code: "ECONNRESET" });
    expect(raw.query).toHaveBeenCalledTimes(1);
  });
  it("retries only an explicitly approved single idempotent write", async () => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValueOnce(failure("ECONNRESET"));
    const parameters = ["active", 42];
    const pending = managed.idempotentWrite("UPDATE lab SET status=? WHERE id=?", parameters, {
      idempotent: true, reason: "Assignment of the same fixed status to the same primary key; no side-effect triggers.",
    });
    parameters[0] = "changed-after-first-attempt";
    await settleTimer(pending);
    expect(raw.query).toHaveBeenCalledTimes(2);
    expect(raw.query.mock.calls[0][1]).toEqual(["active", 42]);
    expect(raw.query.mock.calls[1][1]).toEqual(["active", 42]);
  });
  it("keeps Buffer/Date parameter types and snapshots their values before replay", async () => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValueOnce(failure("ECONNRESET"));
    const binary = Buffer.from("lab");
    const date = new Date(0);
    const pending = managed.idempotentWrite("UPDATE lab SET payload=?, fixedDate=? WHERE id=?", [binary, date, 42], {
      idempotent: true, reason: "Fixed binary/date assignment to a stable primary key.",
    });
    binary.fill(0);
    date.setTime(1000);
    await settleTimer(pending);
    const parameters = raw.query.mock.calls[1][1] as unknown[];
    expect(Buffer.isBuffer(parameters[0])).toBe(true);
    expect((parameters[0] as Buffer).toString()).toBe("lab");
    expect(parameters[1]).toBeInstanceOf(Date);
    expect((parameters[1] as Date).getTime()).toBe(0);
  });
  it("refuses missing approval, read callbacks and multi-statement writes", async () => {
    const { raw, managed } = fakePool();
    await expect(managed.idempotentWrite("UPDATE x SET n=1", [], { idempotent: true, reason: " " })).rejects.toThrow("explicit");
    await expect(managed.idempotentWrite("UPDATE x SET n=1; COMMIT", [], { idempotent: true, reason: "no" })).rejects.toThrow("explicit");
    await expect(managed.read("CALL side_effect()" )).rejects.toThrow("not_replayable");
    expect(raw.query).not.toHaveBeenCalled();
  });
});

describe("read classification", () => {
  it.each(["SELECT 1", "select count(*) from lab", "SELECT `id` FROM `users` WHERE `id` = ?", "SELECT SUM(n) FROM lab WHERE (n IN (?, ?))"])("allows ordinary read: %s", statement => {
    expect(isReplayableDatabaseRead(statement)).toBe(true);
  });
  it.each([
    "SELECT 1; INSERT INTO x VALUES (1)", "SELECT id FROM x FOR UPDATE", "SELECT id FROM x LOCK IN SHARE MODE",
    "SELECT id INTO OUTFILE '/tmp/test' FROM x", "SELECT @n:=1", "SELECT GET_LOCK('x', 1)",
    "SELECT custom_side_effect()", "SELECT schema_name.count(*)", "SELECT `count`(*)", "SELECT 1 /* hidden */",
    "SELECT 1 -- hidden", "CALL procedure()", "WITH x AS (SELECT 1) SELECT * FROM x",
  ])("does not automatically replay side-effect/ambiguous SQL: %s", statement => {
    expect(isReplayableDatabaseRead(statement)).toBe(false);
  });
});

describe("Drizzle integration leaves transaction/mutation semantics unchanged", () => {
  it("ordinary ORM selects get the retry without changing any existing helper", async () => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValueOnce(failure("ECONNRESET"));
    const db = drizzle({ client: managed.pool });
    await settleTimer(Promise.resolve(db.select().from(companies).limit(1)));
    expect(raw.query).toHaveBeenCalledTimes(2);
  });
  it("ORM inserts and raw increment mutations never replay", async () => {
    const { raw, managed } = fakePool();
    raw.query.mockRejectedValue(failure("ECONNRESET"));
    const db = drizzle({ client: managed.pool });
    await expect(db.insert(companies).values({ name: "synthetic-lab", shortName: "LAB" })).rejects.toThrow();
    expect(raw.query).toHaveBeenCalledTimes(1);
    await expect(db.execute(sql`UPDATE users SET sessionVersion = sessionVersion + 1 WHERE id = 42`)).rejects.toThrow();
    expect(raw.query).toHaveBeenCalledTimes(2);
  });
  it("does not retry statements inside a transaction or replay its callback", async () => {
    const { connection, managed } = fakePool();
    connection.query.mockResolvedValueOnce([[], []]).mockRejectedValueOnce(failure("ECONNRESET"));
    const db = drizzle({ client: managed.pool });
    const callback = vi.fn(async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => { await tx.select().from(companies); });
    await expect(db.transaction(callback)).rejects.toThrow();
    expect(callback).toHaveBeenCalledTimes(1);
    // BEGIN + failed SELECT + ROLLBACK; SELECT is not repeated.
    expect(connection.query).toHaveBeenCalledTimes(3);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
});

describe("recoverable readiness probe", () => {
  it("can fail then recover through the same pool, without restart or retry loop", async () => {
    const { raw, managed, connection } = fakePool();
    raw.getConnection.mockRejectedValueOnce(failure("ECONNREFUSED"));
    await expect(managed.probe()).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await expect(managed.probe()).resolves.toBeUndefined();
    expect(raw.getConnection).toHaveBeenCalledTimes(2);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
  it("bounds an acquisition and destroys a connection returned after the timeout", async () => {
    const { raw, managed, connection } = fakePool();
    let resolveAcquisition!: (connection: unknown) => void;
    raw.getConnection.mockImplementationOnce(() => new Promise(resolve => { resolveAcquisition = resolve; }));
    const outcome = managed.probe(100).catch(error => error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await outcome).toMatchObject({ message: "database_probe_timeout" });
    resolveAcquisition(connection);
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.destroy).toHaveBeenCalledTimes(1);
    expect(connection.query).not.toHaveBeenCalled();
    await expect(managed.probe(100)).resolves.toBeUndefined();
  });
  it("destroys an acquired connection whose query stalls, then recovers", async () => {
    const { managed, connection } = fakePool();
    connection.query.mockImplementationOnce(() => new Promise(() => undefined));
    const outcome = managed.probe(100).catch(error => error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await outcome).toMatchObject({ message: "database_probe_timeout" });
    expect(connection.destroy).toHaveBeenCalledTimes(1);
    await expect(managed.probe(100)).resolves.toBeUndefined();
  });
});
