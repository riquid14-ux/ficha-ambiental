import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateArtifacts, validateBaseline, sha256, splitSql } from "../validate-baseline.mjs";
import { applyBaseline, assertEmptyDatabase, connectionOptions } from "../apply-baseline.mjs";

const baseline = () => validateBaseline();
const fixture = () => {
  const b = baseline();
  return { sql: readFileSync(new URL("./0000_stand_schema_baseline.sql", import.meta.url), "utf8"), expectedHash: b.hash, snapshot: structuredClone(b.snapshot), journal: structuredClone(b.journal), manifest: structuredClone(b.manifest) };
};

test("full current schema validates, including six INT IDs and 86 table PKs", () => {
  const b = baseline();
  assert.equal(b.tableCount, 86);
  for (const table of ["access_requests", "sin01_certification_workspaces", "standards_training_progress", "gamma_workbook_editions"]) assert.ok(b.snapshot.tables[table]);
  for (const table of ["user_feedback", "kpi_metrics", "kpi_submissions", "kpi_values", "kpi_submission_changes", "kpi_targets"]) assert.equal(b.snapshot.tables[table].columns.id.type, "int");
});
test("rejects baseline integrity tamper", () => { const f = fixture(); f.sql += "\n"; assert.throws(() => validateArtifacts(f), /SHA-256/); });
test("rejects SQL appended after semicolon on same line", () => {
  const f = fixture(); f.sql += "INSERT INTO users (id) VALUES (1);"; f.expectedHash = sha256(f.sql); assert.throws(() => validateArtifacts(f), /other than CREATE/);
});
test("rejects destructive SQL, executable comments and SERIAL even with recomputed hash", () => {
  for (const sql of ["DROP TABLE users;", "/*! INSERT INTO users (id) VALUES (1) */;", "/*M! DROP TABLE users */;"]) {
    const f = fixture(); f.sql += sql; f.expectedHash = sha256(f.sql); assert.throws(() => validateArtifacts(f));
  }
  const f = fixture(); f.sql = f.sql.replace("`id` int AUTO_INCREMENT", "`id` serial AUTO_INCREMENT"); f.expectedHash = sha256(f.sql); assert.throws(() => validateArtifacts(f), /serial/);
});
test("rejects changed schema, missing tables and missing PKs", () => {
  const f = fixture(); f.schema = "changed"; assert.throws(() => validateArtifacts(f), /Schema changed/);
  delete f.schema; delete f.snapshot.tables.users; assert.throws(() => validateArtifacts(f), /inventory mismatch/);
  const pk = fixture(); pk.sql = pk.sql.replace(/,\n\tCONSTRAINT `users_id` PRIMARY KEY\(`id`\)/, ""); pk.expectedHash = sha256(pk.sql); assert.throws(() => validateArtifacts(pk), /PRIMARY KEY absent/);
});
test("SQL parser preserves ON UPDATE and semicolons in literals, strips comments", () => {
  assert.deepEqual(splitSql("-- heading\nCREATE TABLE `x` (`x` varchar(20) DEFAULT 'a;b', `t` timestamp ON UPDATE CURRENT_TIMESTAMP);/* note */CREATE INDEX `i` ON `x` (`x`);"), ["CREATE TABLE `x` (`x` varchar(20) DEFAULT 'a;b', `t` timestamp ON UPDATE CURRENT_TIMESTAMP)", "CREATE INDEX `i` ON `x` (`x`)"]);
});
test("DB connection has no implicit Dev default and requires explicit database", () => {
  assert.throws(() => connectionOptions({}), /required/);
  assert.throws(() => connectionOptions({ DATABASE_URL: "mysql://localhost" }), /explicit/);
  assert.throws(() => connectionOptions({ DATABASE_SOCKET: "/tmp/test.sock" }), /DATABASE_NAME/);
  const opts = connectionOptions({ DATABASE_SOCKET: "/tmp/test.sock", DATABASE_NAME: "lab" }); assert.equal(opts.multipleStatements, false); assert.equal(opts.database, "lab");
});
test("refuses nonempty databases before any DDL", async () => {
  for (const index of [0, 1, 2]) {
    let i = 0; const calls = [];
    const fake = { query: async sql => { calls.push(sql); return [i++ === index ? [{ name: "present" }] : []]; } };
    await assert.rejects(assertEmptyDatabase(fake), /REFUSED_NONEMPTY_DATABASE/);
    assert.equal(calls.length, 3); assert.ok(calls.every(sql => sql.startsWith("SELECT")));
  }
});
test("without --apply preflight executes only SELECT", async () => {
  const calls = []; const fake = { query: async sql => {
    calls.push(sql);
    if (sql.includes("VERSION()")) return [[{ version: "10.11.14-MariaDB", db: "lab" }]];
    if (sql.includes("DEFAULT_CHARACTER_SET_NAME")) return [[{ charset: "utf8mb4", collation: "utf8mb4_unicode_ci" }]];
    return [[]];
  } };
  const result = await applyBaseline(fake, { baseline: baseline() });
  assert.equal(result.mode, "preflight-only"); assert.ok(calls.every(sql => sql.startsWith("SELECT")));
});
