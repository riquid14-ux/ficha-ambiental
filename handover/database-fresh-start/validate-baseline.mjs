#!/usr/bin/env node
/** Offline validation; never connects to the database. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const sha256 = value => createHash("sha256").update(value).digest("hex");
export const freshStartDirectory = dirname(fileURLToPath(import.meta.url));

/** Split SQL safely, ignoring comments but retaining quoted data/identifiers. */
export function splitSql(sql) {
  const statements = [];
  let statement = "", quote = null;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i], next = sql[i + 1];
    if (quote) {
      statement += c;
      if (c === "\\" && next) { statement += next; i++; }
      else if (c === quote) {
        if (next === quote) { statement += next; i++; }
        else quote = null;
      }
    } else if (c === "'" || c === '"' || c === "`") { quote = c; statement += c; }
    else if (c === "/" && next === "*") {
      if (sql[i + 2] === "!" || sql[i + 2] === "+" || sql.slice(i, i + 4).toUpperCase() === "/*M!") throw new Error("Executable SQL comments are not allowed.");
      const end = sql.indexOf("*/", i + 2);
      if (end < 0) throw new Error("Unterminated SQL comment.");
      i = end + 1; statement += " ";
    } else if (c === "#" || (c === "-" && next === "-" && /\s|>/.test(sql[i + 2] ?? " "))) {
      const end = sql.indexOf("\n", i);
      i = end < 0 ? sql.length : end; statement += " ";
    } else if (c === ";") {
      if (statement.trim()) statements.push(statement.trim());
      statement = "";
    } else statement += c;
  }
  if (quote) throw new Error("Unterminated SQL quote.");
  if (statement.trim()) statements.push(statement.trim());
  return statements;
}

export function validateArtifacts({ sql, snapshot, journal, manifest, expectedHash, schema }) {
  const actual = sha256(sql);
  if (actual !== expectedHash) throw new Error("SHA-256 da baseline não corresponde ao manifesto.");
  if (snapshot.dialect !== "mysql" || journal.dialect !== "mysql" || manifest.dialect !== "mysql") throw new Error("Unexpected dialect.");
  if (journal.entries?.length !== 1 || journal.entries[0].idx !== 0 || journal.entries[0].tag + ".sql" !== manifest.baseline || !journal.entries[0].breakpoints) throw new Error("Journal must contain exactly one fresh baseline.");
  const names = Object.keys(snapshot.tables).sort();
  if (!names.length || names.length !== manifest.tableCount || JSON.stringify(names) !== JSON.stringify(manifest.tables)) throw new Error("Snapshot/manifest table inventory mismatch.");
  if (schema !== undefined && sha256(schema) !== manifest.schemaSha256) throw new Error("Schema changed: regenerate the fresh-start baseline before release.");
  const statements = splitSql(sql);
  const creates = new Map();
  for (const statement of statements) {
    const table = /^CREATE TABLE `([\w]+)`\s*\(/i.exec(statement);
    if (table) {
      if (creates.has(table[1])) throw new Error("Duplicate CREATE TABLE.");
      creates.set(table[1], statement);
      if (!/\)\s+ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci$/i.test(statement)) throw new Error(`InnoDB/charset/collation policy absent: ${table[1]}`);
      if (!/PRIMARY KEY\s*\(/i.test(statement)) throw new Error(`PRIMARY KEY absent: ${table[1]}`);
      if (/\bserial\b|FOREIGN KEY/i.test(statement)) throw new Error(`Unsupported serial or unexpected FK: ${table[1]}`);
    } else if (!/^CREATE (?:UNIQUE )?INDEX `[\w]+` ON `[\w]+` \([^;]+\)$/i.test(statement)) {
      throw new Error("Baseline contains a statement other than CREATE TABLE/INDEX.");
    }
  }
  if (JSON.stringify([...creates.keys()].sort()) !== JSON.stringify(names)) throw new Error("SQL/snapshot table inventory mismatch.");
  for (const [name, table] of Object.entries(snapshot.tables)) {
    const statement = creates.get(name);
    const sqlColumns = [...statement.matchAll(/^\s*`([\w]+)`\s+([^\n]+)/gm)];
    if (sqlColumns.length !== Object.keys(table.columns).length) throw new Error(`Column count mismatch: ${name}`);
    for (const [columnName, column] of Object.entries(table.columns)) {
      const emitted = sqlColumns.find(match => match[1] === columnName)?.[2];
      if (!emitted || !emitted.toLowerCase().startsWith(column.type.toLowerCase())) throw new Error(`Column/type mismatch: ${name}.${columnName}`);
      if (column.autoincrement && !/AUTO_INCREMENT/.test(emitted)) throw new Error(`AUTO_INCREMENT absent: ${name}.${columnName}`);
    }
    const primary = Object.values(table.compositePrimaryKeys ?? {});
    if (!primary.length && !Object.values(table.columns).some(column => column.primaryKey)) throw new Error(`Snapshot PRIMARY KEY absent: ${name}`);
    for (const key of primary) if (!statement.includes(`PRIMARY KEY(${key.columns.map(column => "`" + column + "`").join(",")})`)) throw new Error(`SQL/snapshot PRIMARY KEY mismatch: ${name}`);
  }
  for (const table of ["user_feedback", "kpi_metrics", "kpi_submissions", "kpi_values", "kpi_submission_changes", "kpi_targets"]) {
    const column = snapshot.tables[table]?.columns.id;
    if (column?.type !== "int" || !column.autoincrement || !column.notNull) throw new Error(`Expected INT AUTO_INCREMENT NOT NULL: ${table}.id`);
  }
  return { hash: actual, tableCount: names.length, statements, snapshot, manifest, journal };
}

export function validateBaseline(directory = freshStartDirectory) {
  const migrations = join(directory, "drizzle");
  const manifest = JSON.parse(readFileSync(join(migrations, "baseline-manifest.json"), "utf8"));
  const sql = readFileSync(join(migrations, manifest.baseline), "utf8");
  const checksum = readFileSync(join(directory, "SCHEMA_BASELINE_SHA256.txt"), "utf8").trim().split(/\s+/)[0];
  for (const line of readFileSync(join(migrations, "SHA256SUMS"), "utf8").trim().split("\n")) {
    const match = /^([a-f0-9]{64})  ([\w./-]+)$/.exec(line);
    if (!match || match[2].includes("..") || sha256(readFileSync(join(migrations, match[2]))) !== match[1]) throw new Error("Invalid artifact SHA256SUMS.");
  }
  const schemaPath = resolve(directory, "../../drizzle/schema.ts");
  return validateArtifacts({ sql, expectedHash: checksum, manifest,
    snapshot: JSON.parse(readFileSync(join(migrations, "meta/0000_snapshot.json"), "utf8")),
    journal: JSON.parse(readFileSync(join(migrations, "meta/_journal.json"), "utf8")),
    schema: existsSync(schemaPath) ? readFileSync(schemaPath) : undefined,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = validateBaseline();
  console.log(`Baseline válida: ${result.tableCount} tabelas, InnoDB, PRIMARY KEY, utf8mb4_unicode_ci, apenas CREATE TABLE/INDEX, SHA-256 ${result.hash}.`);
}
