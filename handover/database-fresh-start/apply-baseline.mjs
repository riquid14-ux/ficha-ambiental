#!/usr/bin/env node
/** Fresh-start installer. Production mysql2 only; no drizzle-kit, pnpm or network install. */
import mysql from "mysql2/promise";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validateBaseline } from "./validate-baseline.mjs";

export function connectionOptions(env = process.env) {
  if (env.DATABASE_SOCKET) {
    if (!env.DATABASE_NAME) throw new Error("DATABASE_NAME is required with DATABASE_SOCKET.");
    return { socketPath: env.DATABASE_SOCKET, database: env.DATABASE_NAME, user: env.DATABASE_USER || "root", password: env.DATABASE_PASSWORD || "", charset: "utf8mb4", multipleStatements: false, connectTimeout: 10000 };
  }
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is required; no default database connection is permitted.");
  const url = new URL(env.DATABASE_URL);
  if (url.protocol !== "mysql:" || !url.pathname.slice(1)) throw new Error("Expected mysql:// URL with explicit database name.");
  return { host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database: decodeURIComponent(url.pathname.slice(1)), charset: "utf8mb4", multipleStatements: false, connectTimeout: 10000 };
}

export async function assertEmptyDatabase(connection) {
  const [tables] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()");
  const [routines] = await connection.query("SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()");
  const [events] = await connection.query("SELECT EVENT_NAME FROM information_schema.EVENTS WHERE EVENT_SCHEMA = DATABASE()");
  if (tables.length || routines.length || events.length) throw new Error("REFUSED_NONEMPTY_DATABASE: fresh start requires zero tables, views, routines and events. No DDL executed.");
}

export async function verifyInstalledBaseline(connection, baseline, { includeJournal = false } = {}) {
  const [tables] = await connection.query("SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME");
  const expected = [...baseline.manifest.tables, ...(includeJournal ? ["__drizzle_migrations"] : [])].sort();
  if (JSON.stringify(tables.map(table => table.TABLE_NAME).sort()) !== JSON.stringify(expected)) throw new Error("Installed table inventory mismatch.");
  if (tables.some(table => table.ENGINE !== "InnoDB" || table.TABLE_COLLATION !== baseline.manifest.collation)) throw new Error("Installed engine/collation mismatch.");
  const [keys] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'PRIMARY KEY'");
  if (keys.length !== expected.length) throw new Error("Installed table missing PRIMARY KEY.");
  const [foreignKeys] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY'");
  if (foreignKeys.length) throw new Error("Unexpected foreign key.");
  const [columns] = await connection.query("SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()");
  for (const [tableName, table] of Object.entries(baseline.snapshot.tables)) {
    const actualColumns = columns.filter(column => column.TABLE_NAME === tableName);
    if (actualColumns.length !== Object.keys(table.columns).length) throw new Error(`Installed column count mismatch: ${tableName}`);
    for (const [columnName, column] of Object.entries(table.columns)) {
      const actual = actualColumns.find(item => item.COLUMN_NAME === columnName);
      if (!actual) throw new Error(`Installed column missing: ${tableName}.${columnName}`);
      if (column.autoincrement && (actual.DATA_TYPE !== "int" || !actual.EXTRA.includes("auto_increment"))) throw new Error(`Installed INT AUTO_INCREMENT mismatch: ${tableName}.${columnName}`);
    }
  }
  return { applicationTables: baseline.tableCount, totalTables: tables.length, primaryKeys: keys.length, foreignKeys: foreignKeys.length, engine: "InnoDB", collation: baseline.manifest.collation };
}

export async function applyBaseline(connection, { apply = false, baseline = validateBaseline(), onProgress = () => {} } = {}) {
  const [[server]] = await connection.query("SELECT VERSION() AS version, DATABASE() AS db");
  if (!server.db) throw new Error("No explicit target database selected.");
  if (!/^10\.11\..*MariaDB/.test(server.version)) throw new Error("This installer is validated for MariaDB 10.11 only.");
  const [[database]] = await connection.query("SELECT DEFAULT_CHARACTER_SET_NAME AS charset, DEFAULT_COLLATION_NAME AS collation FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = DATABASE()");
  if (database.charset !== "utf8mb4" || database.collation !== baseline.manifest.collation) throw new Error("Create the empty DB with CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci before installing.");
  await assertEmptyDatabase(connection);
  if (!apply) return { mode: "preflight-only", version: server.version, tablesToCreate: baseline.tableCount, hash: baseline.hash };
  // MariaDB DDL implicitly commits. Run with both App nodes stopped and exclusive
  // DBA change control. Failure may leave partial DDL; never retry into that DB.
  await assertEmptyDatabase(connection);
  for (const [index, statement] of baseline.statements.entries()) {
    await connection.query(statement);
    if ((index + 1) % 25 === 0) onProgress(`DDL ${index + 1}/${baseline.statements.length}`);
  }
  await verifyInstalledBaseline(connection, baseline);
  await connection.query("CREATE TABLE `__drizzle_migrations` (`id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY, `hash` TEXT NOT NULL, `created_at` BIGINT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
  await connection.execute("INSERT INTO `__drizzle_migrations` (`hash`, `created_at`) VALUES (?, ?)", [baseline.hash, baseline.journal.entries[0].when]);
  const [[stamp]] = await connection.query("SELECT hash, created_at FROM `__drizzle_migrations`");
  if (stamp.hash !== baseline.hash || Number(stamp.created_at) !== baseline.journal.entries[0].when) throw new Error("Migration stamp verification failed.");
  return { mode: "applied", version: server.version, ...(await verifyInstalledBaseline(connection, baseline, { includeJournal: true })), hash: baseline.hash, migrationStamp: "verified" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let connection;
  try {
    const flags = process.argv.slice(2);
    if (flags.some(flag => flag !== "--apply")) throw new Error("Usage: node apply-baseline.mjs [--apply]. Without --apply: read-only preflight.");
    const baseline = validateBaseline();
    connection = await mysql.createConnection(connectionOptions());
    console.log(JSON.stringify(await applyBaseline(connection, { apply: flags.includes("--apply"), baseline, onProgress: console.log }), null, 2));
  } catch (error) {
    // Do not print SQL, endpoint credentials, or complete connection objects.
    console.error(error.code ? `Fresh start failed: ${error.code}. The empty laboratory/DBA target may now contain partial DDL; do not retry automatically.` : error.message);
    process.exitCode = 1;
  } finally { if (connection) await connection.end(); }
}
