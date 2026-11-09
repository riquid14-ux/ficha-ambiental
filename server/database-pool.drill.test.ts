import { createServer, type Connection } from "mysql2";
import type { Server as NetServer, Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createDatabasePool, type ManagedDatabasePool } from "./database-retry";

// Protocol simulator, bound ONLY to loopback. It exercises the real mysql2
// client/pool and real TCP disconnects, not a MariaDB/Galera server simulation.
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
type ProtocolConnection = Connection & {
  sequenceId: number;
  writeColumns: (columns: unknown[]) => void;
  writeTextRow: (row: string[]) => void;
};

type LabServer = {
  port: number;
  connections: Set<Connection>;
  listener: NetServer;
  close: () => Promise<void>;
  onQuery: (query: string, connection: Connection) => void;
};
async function loopbackServer(port = 0): Promise<LabServer> {
  const connections = new Set<Connection>();
  let sequence = 0;
  const server = createServer(() => undefined);
  const listener = (server as unknown as { _server: NetServer })._server;
  const lab: LabServer = {
    port: 0, listener, connections,
    close: async () => {
      for (const connection of connections) {
        (connection as unknown as { stream: Socket }).stream.destroy();
      }
      await new Promise<void>(resolve => listener.close(() => resolve()));
    },
    onQuery: (_query, connection) => {
      // Probe and read just need a valid result packet; no business data.
      const protocol = connection as ProtocolConnection;
      protocol.writeColumns([{ catalog: "def", schema: "synthetic", table: "", orgTable: "", name: "ok", orgName: "ok", columnType: 3, characterSet: 33, flags: 0, columnLength: 1, decimals: 0 }]);
      protocol.writeTextRow(["1"]);
      connection.writeEof();
    },
  };
  server.on("connection", connection => {
    connections.add(connection);
    connection.on("error", (error: Error & { code?: string }) => {
      if (error.code !== "PROTOCOL_CONNECTION_LOST" && error.code !== "ECONNRESET") {
        console.log(`LOOPBACK_SERVER_ERROR: ${error.message}`);
      }
      connections.delete(connection);
    });
    (connection as unknown as { stream: Socket }).stream.on("close", () => connections.delete(connection));
    connection.serverHandshake({
      protocolVersion: 10, serverVersion: "5.7.0-north-start-loopback-drill", connectionId: ++sequence,
      statusFlags: 2, characterSet: 33, capabilityFlags: 0xf7ff,
      authCallback: (_parameters: unknown, done: (error: null) => void) => {
        done(null);
        (connection as ProtocolConnection).sequenceId = 0;
      },
    });
    connection.on("query", (query: string) => lab.onQuery(query, connection));
    connection.on("packet", () => { (connection as ProtocolConnection).sequenceId = 0; });
    connection.on("quit", () => (connection as unknown as { stream: Socket }).stream.end());
  });
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(port, "127.0.0.1", () => {
      listener.off("error", reject);
      resolve();
    });
  });
  lab.port = (listener.address() as { port: number }).port;
  cleanups.push(lab.close);
  return lab;
}
function labPool(port: number, overrides: NodeJS.ProcessEnv = {}): ManagedDatabasePool {
  const managed = createDatabasePool(`mysql://synthetic@127.0.0.1:${port}/synthetic`, {
    DB_POOL_SIZE: "4", DB_POOL_IDLE_TIMEOUT_MS: "200", DB_POOL_CONNECT_TIMEOUT_MS: "300", ...overrides,
  });
  cleanups.push(managed.close);
  return managed;
}

describe("database real TCP pool drills (loopback only)", () => {
  it("drops an open connection during a read and reconnects exactly once", async () => {
    const server = await loopbackServer();
    const pool = labPool(server.port);
    await pool.probe(1000);
    let attempts = 0;
    const normal = server.onQuery;
    server.onQuery = (query, connection) => {
      attempts++;
      if (attempts === 1) (connection as unknown as { stream: Socket }).stream.destroy();
      else normal(query, connection);
    };
    const started = performance.now();
    await expect(pool.read("SELECT 1")).resolves.toBeDefined();
    const elapsed = performance.now() - started;
    expect(attempts).toBe(2);
    expect(elapsed).toBeGreaterThanOrEqual(1450);
    expect(elapsed).toBeLessThan(3000);
    console.log(`TCP_READ_RETRY: attempts=${attempts}; elapsed_ms=${Math.round(elapsed)}; recovered_same_pool=true`);
  }, 8_000);

  it("a ~4s outage can outlast one retry; the next readiness probe recovers the same pool", async () => {
    const first = await loopbackServer();
    const pool = labPool(first.port);
    await pool.probe(1000);
    const port = first.port;
    await first.close();
    const started = performance.now();
    const error = await pool.read("SELECT 1").catch(error => error);
    const code = (error as { code: string }).code;
    expect(code).toBe("ECONNREFUSED");
    const elapsed = performance.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(1450);
    expect(elapsed).toBeLessThan(3000);
    await expect(pool.probe(500)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await pause(Math.max(0, 4_000 - (performance.now() - started)));
    await loopbackServer(port);
    await expect(pool.probe(1000)).resolves.toBeUndefined();
    await expect(pool.read("SELECT 1")).resolves.toBeDefined();
    console.log(`TCP_4S_OUTAGE: initial_read_error=${code}; retry_elapsed_ms=${Math.round(elapsed)}; readiness_recovered_without_restart=true`);
  }, 10_000);

  it("honours the real connection ceiling and active idle timeout", async () => {
    const server = await loopbackServer();
    const pool = labPool(server.port);
    const acquired = await Promise.all(Array.from({ length: 4 }, () => pool.pool.getConnection()));
    expect(server.connections.size).toBe(4);
    let fifthResolved = false;
    const fifth = pool.pool.getConnection().then(connection => { fifthResolved = true; return connection; });
    await pause(100);
    expect(fifthResolved).toBe(false);
    expect(server.connections.size).toBe(4);
    acquired[0].release();
    const fifthConnection = await fifth;
    fifthConnection.release();
    acquired.slice(1).forEach(connection => connection.release());
    await pause(1_250);
    expect(server.connections.size).toBe(0);
    await expect(pool.probe(1000)).resolves.toBeUndefined();
    console.log("TCP_POOL_LIMIT_IDLE: max_connections=4; fifth_queued=true; idle_connections_after_sweep=0; reconnect_after_idle=true");
  }, 8_000);
});
