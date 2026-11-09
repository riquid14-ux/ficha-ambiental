#!/usr/bin/env node
/** Generate only; never connects to a database or applies migrations. */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const directory = dirname(fileURLToPath(import.meta.url));
const freshStart = dirname(directory);
const root = resolve(directory, "../../..");
const schemaPath = join(root, "drizzle/schema.ts");
const require = createRequire(join(root, "package.json"));
const hash = value => createHash("sha256").update(value).digest("hex");
const filename = "0000_stand_schema_baseline.sql"; // Legacy path retained for existing IT runbooks.
const temporary = mkdtempSync(join(directory, ".generate-"));
try {
  const cli = join(root, "node_modules/drizzle-kit/bin.cjs");
  const result = spawnSync(process.execPath, [cli, "generate", "--dialect", "mysql", "--schema", schemaPath, "--out", temporary, "--name", "stand_schema_baseline"], {
    cwd: root, env: { ...process.env, DATABASE_URL: "" }, encoding: "utf8",
  });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  if (result.status !== 0) throw new Error("drizzle-kit generation failed; no baseline applied.");
  const snapshot = JSON.parse(readFileSync(join(temporary, "meta/0000_snapshot.json"), "utf8"));
  let sql = readFileSync(join(temporary, filename), "utf8");
  const policies = [];
  for (const table of Object.values(snapshot.tables)) {
    const hasPrimary = Object.keys(table.compositePrimaryKeys ?? {}).length > 0 || Object.values(table.columns).some(column => column.primaryKey);
    if (hasPrimary) continue;
    // This one existing NOT NULL unique identity needs an explicit Galera PK.
    // Do not invent IDs, change other columns, or convert existing data.
    const columns = ["userId", "courseId", "version"];
    const identity = table.indexes?.standards_training_progress_actor_version_uq;
    if (table.name !== "standards_training_progress" || !identity?.isUnique || JSON.stringify(identity.columns) !== JSON.stringify(columns) || columns.some(name => !table.columns[name]?.notNull)) {
      throw new Error(`Explicit PRIMARY KEY absent on ${table.name}; review the schema before release.`);
    }
    const name = "standards_training_progress_actor_version_pk";
    table.compositePrimaryKeys[name] = { name, columns };
    const expression = new RegExp("(CREATE TABLE `" + table.name + "` \\([\\s\\S]*?)(\\n\\);)");
    if (!expression.test(sql)) throw new Error(`CREATE TABLE absent: ${table.name}`);
    sql = sql.replace(expression, "$1,\n\tCONSTRAINT `" + name + "` PRIMARY KEY(`userId`,`courseId`,`version`)$2");
    policies.push({ table: table.name, policy: "explicit-primary-key-from-existing-not-null-unique", name, columns });
  }
  sql = sql.replace(/(CREATE TABLE `[\w]+` \([\s\S]*?\n\));/g, "$1 ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
  sql = "-- North Start: fresh start ONLY. No Dev data or migrations.\n-- Explicit InnoDB/utf8mb4_unicode_ci policy for MariaDB 10.11/Galera.\n" + sql.trimEnd() + "\n";
  const manifest = {
    format: 1, baseline: filename, dialect: "mysql", target: "MariaDB 10.11", tableCount: Object.keys(snapshot.tables).length,
    engine: "InnoDB", charset: "utf8mb4", collation: "utf8mb4_unicode_ci", schemaSha256: hash(readFileSync(schemaPath)),
    drizzleKitVersion: JSON.parse(readFileSync(join(root, "node_modules/drizzle-kit/package.json"), "utf8")).version,
    drizzleOrmVersion: JSON.parse(readFileSync(join(root, "node_modules/drizzle-orm/package.json"), "utf8")).version,
    policies, tables: Object.keys(snapshot.tables).sort(),
  };
  const journal = JSON.parse(readFileSync(join(temporary, "meta/_journal.json"), "utf8"));
  journal.entries[0].tag = filename.slice(0, -4);
  // Stable identities and epoch: regeneration of identical schema is byte-identical.
  snapshot.id = "00000000-0000-4000-8000-000000000002";
  snapshot.prevId = "00000000-0000-0000-0000-000000000000";
  journal.entries[0].when = 1794182400000;
  writeFileSync(join(directory, filename), sql);
  writeFileSync(join(directory, "meta/0000_snapshot.json"), JSON.stringify(snapshot, null, 2) + "\n");
  writeFileSync(join(directory, "meta/_journal.json"), JSON.stringify(journal, null, 2) + "\n");
  writeFileSync(join(directory, "baseline-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(freshStart, "SCHEMA_BASELINE_SHA256.txt"), `${hash(sql)}  handover/database-fresh-start/drizzle/${filename}\n`);
  const files = [filename, "meta/0000_snapshot.json", "meta/_journal.json", "baseline-manifest.json"];
  writeFileSync(join(directory, "SHA256SUMS"), files.map(file => `${hash(readFileSync(join(directory, file)))}  ${file}`).join("\n") + "\n");
  console.log(`Generated ${manifest.tableCount} tables. No database connection or migration executed. Policies: ${JSON.stringify(policies)}`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
