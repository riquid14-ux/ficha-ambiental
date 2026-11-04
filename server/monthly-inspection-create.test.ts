import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { TrpcContext } from "./_core/context";
import type { User } from "../drizzle/schema";

vi.mock("./db", () => ({
  getDb: vi.fn(),
  getUserById: vi.fn(),
  insertAuditLog: vi.fn(),
}));
vi.mock("./storage", () => ({
  storageGet: vi.fn(),
  storagePut: vi.fn(),
  storageGetSignedUrl: vi.fn(),
}));
import { getDb } from "./db";
import {
  createMonthlyReport,
  ensureMonthlyWeeklyCatalogue,
} from "./monthly-inspection-data";
import { createMonthlyInspectionRouter } from "./monthly-inspection-router";
import {
  monthlyInspectionCatalog,
  monthlyInspectionReports,
  monthlyInspectionItems,
  measures,
  sections,
  projects,
} from "../drizzle/schema";

const names = {
  catalog: getTableName(monthlyInspectionCatalog),
  reports: getTableName(monthlyInspectionReports),
  items: getTableName(monthlyInspectionItems),
  measures: getTableName(measures),
  sections: getTableName(sections),
  projects: getTableName(projects),
};
const period = { projectId: 12, year: 2026, month: 11 };
type Row = Record<string, any>;
type State = Record<string, Row[]>;
const dialect = new MySqlDialect();

/** Executes the real data helpers against Drizzle SQL predicates, with a
 * project-row mutex and isolated state committed only when the callback succeeds. */
function sqlMock(
  seed: Partial<State> = {},
  options: { missingReport?: boolean; failItems?: boolean } = {}
) {
  let state: State = Object.fromEntries(
    Object.values(names).map(name => [name, []])
  );
  Object.assign(state, structuredClone(seed));
  state[names.projects] = [{ id: 12 }];
  const events: string[] = [];
  let tail = Promise.resolve();
  let transactions = 0;
  let rollbacks = 0;
  const db = {
    select: vi.fn(() => {
      throw new Error("Global SELECT forbidden: use tx");
    }),
    transaction: async (callback: (tx: any) => Promise<any>) => {
      transactions++;
      let local: State | undefined;
      let release: (() => void) | undefined;
      const lock = async () => {
        if (local) return;
        const previous = tail;
        tail = new Promise<void>(resolve => {
          release = resolve;
        });
        await previous;
        local = structuredClone(state);
        events.push("lock:project");
      };
      const tx = {
        select: () => {
          let table: string;
          let predicate: any;
          let locking = false;
          const query: any = {
            from: (value: any) => {
              table = getTableName(value);
              return query;
            },
            where: (value: any) => {
              predicate = value;
              return query;
            },
            orderBy: () => query,
            for: () => {
              locking = true;
              return query;
            },
            then: (resolve: any, reject: any) =>
              (async () => {
                if (locking && table === names.projects) await lock();
                if (!local) throw new Error("SELECT before project lock");
                events.push(`select:${table}`);
                let rows = local[table];
                if (predicate) {
                  const sql = dialect.sqlToQuery(predicate);
                  // Fail closed if this small SQL double sees unsupported syntax.
                  const clauses = [
                    ...sql.sql.matchAll(
                      /`[^`]+`\.`([^`]+)`\s*(=\s*\?|is null)/g
                    ),
                  ];
                  if (!clauses.length)
                    throw new Error(`Unsupported SQL: ${sql.sql}`);
                  rows = rows.filter(row => {
                    let index = 0;
                    return clauses
                      .map(clause =>
                        clause[2] === "is null"
                          ? row[clause[1]] === null
                          : row[clause[1]] === sql.params[index++]
                      )
                      .every(Boolean);
                  });
                }
                if (
                  options.missingReport &&
                  table === names.reports &&
                  local[table].length
                )
                  return [];
                return rows;
              })().then(resolve, reject),
          };
          return query;
        },
        insert: (value: any) => ({
          values: async (values: Row | Row[]) => {
            if (!local) throw new Error("INSERT before lock");
            const table = getTableName(value);
            events.push(`insert:${table}`);
            if (table === names.items && options.failItems)
              throw new Error("SQL item insert failed");
            const rows = Array.isArray(values) ? values : [values];
            const firstId = local[table].length + 1;
            rows.forEach((row, offset) =>
              local![table].push({
                ...(table === names.catalog ? { active: 1 } : {}),
                ...(table === names.reports
                  ? { status: "draft", revision: 1 }
                  : {}),
                ...row,
                id: firstId + offset,
              })
            );
            return [{ insertId: firstId }];
          },
        }),
      };
      try {
        const result = await callback(tx);
        if (local) state = local;
        events.push("commit");
        return result;
      } catch (error) {
        rollbacks++;
        events.push("rollback");
        throw error;
      } finally {
        release?.();
      }
    },
  };
  vi.mocked(getDb).mockResolvedValue(db as any);
  return {
    db,
    events,
    get state() {
      return state;
    },
    get transactions() {
      return transactions;
    },
    get rollbacks() {
      return rollbacks;
    },
  };
}
function weeklySeed(): State {
  return {
    [names.measures]: [
      {
        id: 101,
        projectId: 12,
        catalogueScope: "weekly",
        sectionId: 10,
        orderIndex: 0,
        number: "1.2",
        description: "Exact GC description",
      },
    ],
    [names.sections]: [
      {
        id: 10,
        projectId: 12,
        catalogueScope: "weekly",
        orderIndex: 0,
        name: "GC section",
      },
    ],
  };
}
function existingCatalogue(active = 1): Row[] {
  return [
    {
      id: 7,
      projectId: 12,
      active,
      linkedWeeklyMeasureId: null,
      number: "PAAO-1",
      description: "Independent text",
      sectionName: "PAAO",
      orderIndex: 0,
    },
  ];
}
function caller(role: User["role"] = "raa") {
  const access = {
    assertProjectAccess: vi.fn(async () => ({
      id: 12,
      code: "SIN02",
      enabledModules: '["ficha"]',
    })),
    assertProjectModuleAccess: vi.fn(async () => ({})),
  };
  return {
    access,
    api: createMonthlyInspectionRouter(access).createCaller({
      user: { id: 8, role } as User,
      req: { headers: {} },
      res: {},
    } as TrpcContext),
  };
}
beforeEach(() => vi.clearAllMocks());

describe("monthly create real data implementation / simulated SQL only", () => {
  it("RAA creates SIN02 2026/11 and bootstraps exact GC snapshots in one transaction", async () => {
    const mock = sqlMock(weeklySeed());
    const { api, access } = caller();
    const report = await api.create(period);
    expect(report).toMatchObject({ ...period, ownerId: 8, createdBy: 8 });
    expect(mock.transactions).toBe(1);
    expect(mock.state[names.catalog][0]).toMatchObject({
      linkedWeeklyMeasureId: 101,
      description: "Exact GC description",
      sectionName: "GC section",
    });
    expect(mock.state[names.items][0]).toMatchObject({
      reportId: report.id,
      catalogId: 1,
      descriptionSnapshot: "Exact GC description",
      status: "pendente",
    });
    expect(access.assertProjectAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: "raa" }),
      12
    );
    expect(access.assertProjectModuleAccess).toHaveBeenCalledWith(
      expect.anything(),
      12,
      "ficha"
    );
    expect(mock.db.select).not.toHaveBeenCalled();
  });
  it("uses an existing independent catalogue without querying weekly", async () => {
    const mock = sqlMock({ [names.catalog]: existingCatalogue() });
    await createMonthlyReport(period, 8);
    expect(mock.state[names.items][0].descriptionSnapshot).toBe(
      "Independent text"
    );
    expect(mock.events).not.toContain(`select:${names.measures}`);
    expect(mock.events).not.toContain(`select:${names.sections}`);
  });
  it("existing report returns immediately without catalogue/weekly reads or writes", async () => {
    const existing = { id: 51, ...period, status: "finalized", revision: 2 };
    const mock = sqlMock({ [names.reports]: [existing] });
    expect(await createMonthlyReport(period, 8)).toEqual(existing);
    expect(mock.events).toEqual([
      "lock:project",
      `select:${names.projects}`,
      `select:${names.reports}`,
      "commit",
    ]);
  });
  it("ensure of an existing catalogue never requires GC", async () => {
    const mock = sqlMock({ [names.catalog]: existingCatalogue() });
    expect(await ensureMonthlyWeeklyCatalogue(12, 8)).toEqual({
      imported: 0,
      skipped: 1,
    });
    expect(mock.events).not.toContain(`select:${names.measures}`);
  });
  it.each(["dono_obra", "pm", "observador"] as const)(
    "denies readonly %s before any transaction",
    async role => {
      const mock = sqlMock(weeklySeed());
      await expect(caller(role).api.create(period)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(mock.transactions).toBe(0);
    }
  );
  it("concurrent duplicate calls commit one report/catalogue/item set", async () => {
    const mock = sqlMock(weeklySeed());
    const [first, second] = await Promise.all([
      createMonthlyReport(period, 8),
      createMonthlyReport(period, 8),
    ]);
    expect(first.id).toBe(second.id);
    for (const table of [names.catalog, names.reports, names.items])
      expect(mock.state[table]).toHaveLength(1);
    expect(
      mock.events.filter(event => event === `insert:${names.reports}`)
    ).toHaveLength(1);
  });
  it("missing insertId SELECT row throws explicit error and rolls back bootstrap/report", async () => {
    const mock = sqlMock(weeklySeed(), { missingReport: true });
    await expect(createMonthlyReport(period, 8)).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "Não foi possível recuperar o relatório mensal criado.",
    });
    for (const table of [names.catalog, names.reports, names.items])
      expect(mock.state[table]).toHaveLength(0);
    expect(mock.rollbacks).toBe(1);
  });
  it("failed item SQL rolls back both newly imported catalogue and report", async () => {
    const mock = sqlMock(weeklySeed(), { failItems: true });
    await expect(createMonthlyReport(period, 8)).rejects.toThrow(
      "SQL item insert failed"
    );
    for (const table of [names.catalog, names.reports, names.items])
      expect(mock.state[table]).toHaveLength(0);
    expect(mock.rollbacks).toBe(1);
  });
  it("does not fallback to legacy when project weekly measures have invalid sections", async () => {
    const seed = weeklySeed();
    seed[names.sections][0].projectId = 999;
    seed[names.measures].push({
      ...seed[names.measures][0],
      id: 102,
      projectId: null,
      sectionId: 20,
    });
    seed[names.sections].push({
      id: 20,
      projectId: null,
      catalogueScope: "weekly",
      orderIndex: 0,
      name: "Legacy",
    });
    const mock = sqlMock(seed);
    await expect(createMonthlyReport(period, 8)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(mock.state[names.reports]).toHaveLength(0);
  });
  it("legacy fallback requires both measure and section project NULL and weekly scope", async () => {
    const seed = weeklySeed();
    seed[names.measures][0].projectId = null;
    seed[names.sections][0].projectId = null;
    seed[names.measures].push({
      ...seed[names.measures][0],
      id: 102,
      sectionId: 20,
    });
    seed[names.sections].push({
      id: 20,
      projectId: 999,
      catalogueScope: "weekly",
      orderIndex: 0,
      name: "Foreign",
    });
    seed[names.measures].push({
      ...seed[names.measures][0],
      id: 103,
      catalogueScope: "monthly",
    });
    const mock = sqlMock(seed);
    await createMonthlyReport(period, 8);
    expect(
      mock.state[names.catalog].map(row => row.linkedWeeklyMeasureId)
    ).toEqual([101]);
  });
  it("inactive existing catalogue is not reimported and creates no report", async () => {
    const mock = sqlMock({ [names.catalog]: existingCatalogue(0) });
    await expect(createMonthlyReport(period, 8)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(mock.state[names.reports]).toHaveLength(0);
    expect(mock.events).not.toContain(`select:${names.measures}`);
  });
});
