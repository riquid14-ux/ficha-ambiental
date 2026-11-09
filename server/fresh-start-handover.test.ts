import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

// The installer helpers are tested with synthetic metadata only. Any accidental
// attempt to create a real database connection must fail, even on import.
vi.mock("mysql2/promise", () => ({
  default: { createConnection: vi.fn(() => { throw new Error("Real database connections are forbidden in handover tests."); }) },
}));

const root = resolve(import.meta.dirname, "..");
const handover = resolve(root, "handover/database-fresh-start");
const source = (file: string) => readFileSync(resolve(handover, file), "utf8");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const artifacts = () => ({
  sql: source("drizzle/0000_stand_schema_baseline.sql"),
  expectedHash: source("SCHEMA_BASELINE_SHA256.txt").trim().split(/\s+/)[0],
  manifest: JSON.parse(source("drizzle/baseline-manifest.json")),
  snapshot: JSON.parse(source("drizzle/meta/0000_snapshot.json")),
  journal: JSON.parse(source("drizzle/meta/_journal.json")),
  schema: readFileSync(resolve(root, "drizzle/schema.ts")),
});
const cleanEnvironment = () => ({ PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "test", CI: "true" });

describe("pacote de fresh start para IT", () => {
  it("entrega uma baseline íntegra de 86 tabelas, sem dados nem comandos destrutivos", async () => {
    const { validateArtifacts } = await import("../handover/database-fresh-start/validate-baseline.mjs");
    const input = artifacts();
    const { sql, manifest, snapshot, journal } = input;
    expect(digest(sql)).toBe(input.expectedHash);
    expect((sql.match(/^CREATE TABLE /gim) ?? []).length).toBe(86);
    expect(manifest).toMatchObject({ tableCount: 86, engine: "InnoDB", charset: "utf8mb4", collation: "utf8mb4_unicode_ci", target: "MariaDB 10.11" });
    expect(Object.keys(snapshot.tables).sort()).toEqual(manifest.tables);
    expect(journal.entries).toHaveLength(1);
    expect(journal.entries[0]).toMatchObject({ idx: 0, tag: "0000_stand_schema_baseline", breakpoints: true });
    expect(sql).not.toMatch(/^\s*(?:INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|TRUNCATE|CREATE\s+USER|GRANT|REVOKE)\b/im);
    expect(sql).not.toMatch(/\bserial\b|FOREIGN KEY/i);
    const tables = [...sql.matchAll(/^CREATE TABLE `([\w]+)`\s*\(([\s\S]*?)\) ENGINE=([^;]+);/gm)];
    expect(tables).toHaveLength(86);
    for (const [, , body, policy] of tables) {
      expect(body).toMatch(/PRIMARY KEY\s*\(/);
      expect(policy).toBe("InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
    for (const table of ["user_feedback", "kpi_metrics", "kpi_submissions", "kpi_values", "kpi_submission_changes", "kpi_targets"]) {
      expect(snapshot.tables[table].columns.id).toMatchObject({ type: "int", autoincrement: true, notNull: true });
      const definition = tables.find(([, name]) => name === table)?.[2];
      expect(definition).toMatch(/`id` int AUTO_INCREMENT NOT NULL/);
    }
    const training = tables.find(([, name]) => name === "standards_training_progress")?.[2];
    expect(training).toContain("PRIMARY KEY(`userId`,`courseId`,`version`)");
    expect(validateArtifacts(input)).toMatchObject({ tableCount: 86, hash: input.expectedHash });
  });

  it("recusa checksum alterado, SQL destrutivo e perda de PK ou collation", async () => {
    const { validateArtifacts } = await import("../handover/database-fresh-start/validate-baseline.mjs");
    const input = artifacts();
    expect(() => validateArtifacts({ ...input, expectedHash: "0".repeat(64) })).toThrow(/SHA-256/);
    const destructiveSql = `${input.sql}\nDROP TABLE \`synthetic_forbidden\`;\n`;
    expect(() => validateArtifacts({ ...input, sql: destructiveSql, expectedHash: digest(destructiveSql) })).toThrow(/other than CREATE TABLE\/INDEX/);
    const noPrimaryKey = input.sql.replace("PRIMARY KEY(`id`)", "UNIQUE(`id`)");
    expect(() => validateArtifacts({ ...input, sql: noPrimaryKey, expectedHash: digest(noPrimaryKey) })).toThrow(/PRIMARY KEY absent/);
    const wrongCollation = input.sql.replace("COLLATE=utf8mb4_unicode_ci", "COLLATE=utf8mb4_general_ci");
    expect(() => validateArtifacts({ ...input, sql: wrongCollation, expectedHash: digest(wrongCollation) })).toThrow(/collation policy absent/);
    const staleJournal = { ...input.journal, entries: [...input.journal.entries, { idx: 1, tag: "synthetic_obsolete_migration" }] };
    expect(() => validateArtifacts({ ...input, journal: staleJournal })).toThrow(/exactly one fresh baseline/);
  });

  it("confirma 87 tabelas instaladas com journal técnico sem ligar a uma DB", async () => {
    const { validateArtifacts } = await import("../handover/database-fresh-start/validate-baseline.mjs");
    const { verifyInstalledBaseline } = await import("../handover/database-fresh-start/apply-baseline.mjs");
    const baseline = validateArtifacts(artifacts());
    // Schema names are metadata, not business records; all DB responses are synthetic.
    const names = [...baseline.manifest.tables, "__drizzle_migrations"].sort();
    const tables = names.map(name => ({ TABLE_NAME: name, ENGINE: "InnoDB", TABLE_COLLATION: "utf8mb4_unicode_ci" }));
    const keys = names.map(name => ({ TABLE_NAME: name }));
    const columns = Object.entries(baseline.snapshot.tables).flatMap(([TABLE_NAME, table]: [string, any]) =>
      Object.entries(table.columns).map(([COLUMN_NAME, column]: [string, any]) => ({ TABLE_NAME, COLUMN_NAME, DATA_TYPE: column.type, EXTRA: column.autoincrement ? "auto_increment" : "" })));
    const connection = { query: vi.fn(async (sql: string) => {
      if (sql.includes("information_schema.TABLES")) return [tables];
      if (sql.includes("'PRIMARY KEY'")) return [keys];
      if (sql.includes("'FOREIGN KEY'")) return [[]];
      if (sql.includes("information_schema.COLUMNS")) return [columns];
      throw new Error("Unexpected SQL in synthetic metadata fixture.");
    }) };
    await expect(verifyInstalledBaseline(connection, baseline, { includeJournal: true })).resolves.toMatchObject({ applicationTables: 86, totalTables: 87, primaryKeys: 87, foreignKeys: 0 });
    expect(connection.query.mock.calls.every(([sql]) => sql.startsWith("SELECT "))).toBe(true);
    tables[0].ENGINE = "MyISAM";
    await expect(verifyInstalledBaseline(connection, baseline, { includeJournal: true })).rejects.toThrow(/engine\/collation mismatch/);
    tables[0].ENGINE = "InnoDB";
    keys.pop();
    await expect(verifyInstalledBaseline(connection, baseline, { includeJournal: true })).rejects.toThrow(/missing PRIMARY KEY/);
  });

  it.each(["table", "view", "routine", "event"])("recusa base com %s sintético sem executar DDL", async kind => {
    const { assertEmptyDatabase } = await import("../handover/database-fresh-start/apply-baseline.mjs");
    const connection = { query: vi.fn(async (sql: string) => {
      const occupied = ((kind === "table" || kind === "view") && sql.includes("information_schema.TABLES")) ||
        (kind === "routine" && sql.includes("information_schema.ROUTINES")) ||
        (kind === "event" && sql.includes("information_schema.EVENTS"));
      return [occupied ? [{ syntheticObject: kind }] : []];
    }) };
    await expect(assertEmptyDatabase(connection)).rejects.toThrow(/REFUSED_NONEMPTY_DATABASE/);
    expect(connection.query).toHaveBeenCalledTimes(3);
    expect(connection.query.mock.calls.every(([sql]) => sql.startsWith("SELECT "))).toBe(true);
  });

  it("tem utilitários separados para o primeiro administrador e catálogo sem dados de obra", () => {
    const catalogue = JSON.parse(source("catalogue-template-SIN02.json"));
    expect(catalogue.format).toBe("stand-catalogue-template/v1");
    expect(catalogue.project.code).toBe("SIN02");
    expect(catalogue.sections).toHaveLength(28);
    expect(catalogue.measures).toHaveLength(317);
    expect(catalogue.measures.filter((item: any) => item.catalogueScope === "weekly")).toHaveLength(156);
    expect(catalogue.measures.filter((item: any) => item.catalogueScope === "dcape")).toHaveLength(161);
    expect(source("bootstrap-initial-admin.mjs")).toContain("stdin.isTTY");
    expect(source("bootstrap-initial-admin.mjs")).not.toContain("process.argv[2]");
    const readme = source("README.md");
    expect(readme).toContain("**86 tabelas aplicacionais**");
    expect(readme).toContain("**87 tabelas no total**");
    expect(readme).toContain("Os scripts não carregam `.env` automaticamente");
    expect(readme).toContain("Não há conta nem password pré-definida no pacote");
  });

  it("passa o validador offline entregue ao IT em ambiente limpo", () => {
    const result = spawnSync("node", [resolve(handover, "validate-baseline.mjs")], { encoding: "utf8", env: cleanEnvironment(), timeout: 10_000 });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Baseline válida: 86 tabelas, InnoDB, PRIMARY KEY, utf8mb4_unicode_ci, apenas CREATE TABLE/INDEX");
    expect(result.stdout).toContain(artifacts().expectedHash);
  });
});
