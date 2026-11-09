import { createPool, type Pool, type PoolConnection, type PoolOptions, type QueryOptions } from "mysql2/promise";
import type { ExecuteValues } from "mysql2";
import { serialize, deserialize } from "node:v8";

export const DATABASE_RETRY_DELAY_MS = 1_500;
const CONNECTION_ERRORS = new Set([
  "ECONNRESET", "PROTOCOL_CONNECTION_LOST", "ECONNREFUSED", "EPIPE", "ETIMEDOUT",
]);

export type DatabaseStatement = string | QueryOptions;
export type IdempotentWriteApproval = {
  /** Same single statement and same values must have the same durable effect. */
  idempotent: true;
  /** Explain the UNIQUE key / fixed-value assignment which prevents duplicates. */
  reason: string;
};

export function isDatabaseConnectionError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current = error;
  // Drizzle wraps driver failures in a cause. Do not inspect SQL or messages.
  while (current && typeof current === "object" && !seen.has(current) && seen.size < 8) {
    seen.add(current);
    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string" && CONNECTION_ERRORS.has(candidate.code)) return true;
    current = candidate.cause;
  }
  return false;
}

/** One initial attempt + at most one replay. Never pass a transaction callback. */
async function retryConnectionFailure<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isDatabaseConnectionError(error)) throw error;
    await new Promise<void>(resolve => setTimeout(resolve, DATABASE_RETRY_DELAY_MS));
    return operation(); // Deliberately outside the catch: never a third attempt.
  }
}

function statementSql(statement: DatabaseStatement): string {
  return typeof statement === "string" ? statement : statement.sql;
}

// Conservative policy for automatic replay: exclude raw side-effect functions,
// user variables, comments, multiple statements, locking and SELECT ... INTO.
// Unrecognised reads still execute once; they can be reviewed before extending
// this allowlist. String literals/backtick identifiers are ignored for checks.
const PURE_SELECT_FUNCTIONS = new Set([
  "count", "sum", "avg", "min", "max", "coalesce", "ifnull", "nullif", "if",
  "cast", "convert", "concat", "concat_ws", "lower", "upper", "trim", "ltrim", "rtrim",
  "substring", "substr", "length", "char_length", "abs", "round", "ceil", "ceiling", "floor",
  "date", "year", "month", "day", "dayofmonth", "week", "date_format", "unix_timestamp",
  "from_unixtime", "now", "curdate", "current_timestamp", "json_extract", "json_unquote",
  "json_length", "json_contains", "json_array", "json_object", "group_concat", "greatest", "least",
  // SQL syntax followed by a parenthesis, not function calls.
  "in", "exists", "not", "and", "or", "where", "on", "having", "select", "as", "distinct",
]);

export function isReplayableDatabaseRead(statement: DatabaseStatement): boolean {
  const source = statementSql(statement);
  if (!/^\s*select\b/i.test(source)) return false;
  // Fail closed for comments and delimiters, even if inside a literal.
  if (/[;@]|--|#|\/\*/.test(source)) return false;
  const sql = source.replace(/'(?:''|\\.|[^'\\])*'|"(?:""|\\.|[^"\\])*"|`(?:``|[^`])*`/g, " ");
  if (/\b(into|outfile|dumpfile|for\s+update|for\s+share|lock\s+in\s+share\s+mode)\b/i.test(sql)) return false;
  // Do not classify stored/qualified functions as pure by their final name.
  if (/\.\s*[a-z_]\w*\s*\(/i.test(sql) || /`[^`]+`\s*\(/.test(source)) return false;
  for (const match of Array.from(sql.matchAll(/\b([a-z_]\w*)\s*\(/gi))) {
    if (!PURE_SELECT_FUNCTIONS.has(match[1].toLowerCase())) return false;
  }
  return true;
}

function integerSetting(env: NodeJS.ProcessEnv, name: string, fallback: number, minimum: number): number {
  const value = env[name];
  if (value === undefined || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < minimum) {
    throw new Error(`Invalid ${name}: expected an integer >= ${minimum}`);
  }
  return Number(value);
}

export function databasePoolOptions(databaseUrl: string, env: NodeJS.ProcessEnv = process.env): PoolOptions {
  let url: URL;
  try {
    url = new URL(databaseUrl);
    if (url.protocol !== "mysql:") throw new Error("invalid_protocol");
  } catch {
    throw new Error("Invalid DATABASE_URL: expected a mysql:// URL");
  }
  const connectionLimit = integerSetting(env, "DB_POOL_SIZE", 10, 1);
  // mysql2 v3 activates its idle sweeper only when maxIdle < connectionLimit.
  // Keep half the pool warm, including maxIdle=0 for a single-connection pool.
  const maxIdle = Math.floor(connectionLimit / 2);
  // URI query options must not silently override our safety/size policy,
  // especially false/zero values in mysql2's URI merge implementation.
  for (const key of ["connectionLimit", "maxIdle", "idleTimeout", "queueLimit", "waitForConnections",
    "enableKeepAlive", "keepAliveInitialDelay", "connectTimeout", "multipleStatements"]) url.searchParams.delete(key);
  return {
    uri: url.toString(),
    connectionLimit,
    maxIdle,
    idleTimeout: integerSetting(env, "DB_POOL_IDLE_TIMEOUT_MS", 60_000, 1),
    enableKeepAlive: true,
    keepAliveInitialDelay: integerSetting(env, "DB_POOL_KEEPALIVE_DELAY_MS", 10_000, 0),
    connectTimeout: integerSetting(env, "DB_POOL_CONNECT_TIMEOUT_MS", 5_000, 1),
    waitForConnections: true,
    queueLimit: Math.min(connectionLimit * 10, Number.MAX_SAFE_INTEGER),
    multipleStatements: false,
  };
}

export type ManagedDatabasePool = {
  /** Pool facade for Drizzle; acquired transaction connections are untouched. */
  pool: Pool;
  read: (statement: DatabaseStatement, values?: unknown[]) => Promise<unknown>;
  idempotentWrite: (statement: DatabaseStatement, values: unknown[], approval: IdempotentWriteApproval) => Promise<unknown>;
  /** Fresh, bounded SELECT 1 on every call; does not latch a failed state. */
  probe: (timeoutMs?: number) => Promise<void>;
  close: () => Promise<void>;
};

/** Exported to permit deterministic tests; production uses createDatabasePool. */
export function manageDatabasePool(rawPool: Pool): ManagedDatabasePool {
  const run = (method: "query" | "execute", statement: DatabaseStatement, values?: unknown[]) => {
    if (typeof statement === "string") {
      return method === "query" ? rawPool.query(statement, values) : rawPool.execute(statement, values as ExecuteValues[] | undefined);
    }
    return method === "query" ? rawPool.query(statement, values) : rawPool.execute(statement, values as ExecuteValues[] | undefined);
  };
  const pool = new Proxy(rawPool, {
    get(target, property) {
      if (property === "query" || property === "execute") {
        return (statement: DatabaseStatement, values?: unknown[]) => {
          const operation = () => run(property, statement, values);
          return isReplayableDatabaseRead(statement) ? retryConnectionFailure(operation) : operation();
        };
      }
      const value = Reflect.get(target, property, target);
      // getConnection() deliberately returns the original connection: neither
      // statements within a transaction nor BEGIN/COMMIT/ROLLBACK are replayed.
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return {
    pool,
    read(statement, values) {
      if (!isReplayableDatabaseRead(statement)) {
        return Promise.reject(new Error("database_read_not_replayable"));
      }
      return retryConnectionFailure(() => run("query", statement, values));
    },
    idempotentWrite(statement, values, approval) {
      const sql = statementSql(statement);
      if (approval?.idempotent !== true || !approval.reason?.trim() ||
          !/^\s*(insert|update|delete)\b/i.test(sql) || /;|--|#|\/\*/.test(sql)) {
        return Promise.reject(new Error("database_write_requires_explicit_single_statement_idempotency"));
      }
      // Capture values before attempt 1, so callers cannot mutate parameters
      // between attempts. V8 preserves Buffer/Date types unlike structuredClone
      // which turns a Buffer into Uint8Array and changes mysql2 formatting.
      const parameters = deserialize(serialize(values)) as unknown[];
      const query = typeof statement === "string" ? statement : { ...statement };
      return retryConnectionFailure(() => run("query", query, parameters));
    },
    probe(timeoutMs = 2_000) {
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) return Promise.reject(new Error("invalid_database_probe_timeout"));
      return new Promise<void>((resolve, reject) => {
        let completed = false;
        let connection: PoolConnection | undefined;
        const finish = (error?: unknown) => {
          if (completed) return;
          completed = true;
          clearTimeout(timer);
          if (connection) {
            if (error) connection.destroy();
            else connection.release();
          }
          if (error) reject(error);
          else resolve();
        };
        const timer = setTimeout(() => finish(new Error("database_probe_timeout")), timeoutMs);
        rawPool.getConnection().then(acquired => {
          if (completed) {
            acquired.destroy(); // A late acquisition must not leak a pool slot.
            return;
          }
          connection = acquired;
          acquired.query({ sql: "SELECT 1", timeout: timeoutMs })
            .then(() => finish(), error => finish(error));
        }, error => finish(error));
      });
    },
    close: () => rawPool.end(),
  };
}

export function createDatabasePool(databaseUrl: string, env: NodeJS.ProcessEnv = process.env): ManagedDatabasePool {
  return manageDatabasePool(createPool(databasePoolOptions(databaseUrl, env)));
}
