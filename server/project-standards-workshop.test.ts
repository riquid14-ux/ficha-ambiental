import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
  and: (...conditions: any[]) => ({ conditions }),
}));
import {
  projects,
  projectStandardsMatrices,
  auditLog,
  standardsAssessments,
  standardsPlans,
} from "../drizzle/schema";
import {
  createProjectStandardsRouter,
  storedMatrix,
} from "./project-standards-router";
import { readWorkshop } from "./project-standards-workshop-data";
import {
  WORKSHOP_KEY,
  WORKSHOP_SEED,
} from "../shared/project-standards-workshop";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
} from "../shared/project-standards-matrix";
const rows = new Map<any, any[]>();
const operations: { table: any; kind: string }[] = [];
let failAudit = false;
function matches(row: any, condition: any): boolean {
  return !condition
    ? true
    : condition.conditions
      ? condition.conditions.every((c: any) => matches(row, c))
      : row[condition.column.name] === condition.value;
}
function fakeDb() {
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any;
        const query: any = {
          where: (c: any) => {
            condition = c;
            return query;
          },
          for: () => query,
          orderBy: () => query,
          limit: () => query,
          then: (resolve: any, reject: any) => {
            operations.push({ table, kind: "select" });
            return Promise.resolve(
              (rows.get(table) || [])
                .filter(row => matches(row, condition))
                .map(row =>
                  fields
                    ? Object.fromEntries(
                        Object.entries(fields).map(([key, col]: any) => [
                          key,
                          row[col.name],
                        ])
                      )
                    : { ...row }
                )
            ).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    update: (table: any) => ({
      set: (values: any) => ({
        where: async (c: any) => {
          operations.push({ table, kind: "update" });
          rows
            .get(table)!
            .filter(row => matches(row, c))
            .forEach(row => Object.assign(row, values));
        },
      }),
    }),
    insert: (table: any) => ({
      values: async (value: any) => {
        if (table === auditLog && failAudit) throw new Error("Audit failed");
        operations.push({ table, kind: "insert" });
        rows.get(table)!.push({ id: rows.get(table)!.length + 1, ...value });
      },
    }),
    transaction: async (fn: any) => {
      const snapshot = new Map(
        Array.from(rows, ([table, data]) => [table, structuredClone(data)])
      );
      try {
        return await fn(db);
      } catch (error) {
        snapshot.forEach((data, table) => rows.set(table, data));
        throw error;
      }
    },
  };
  return db;
}
function caller(role = "admin", allowed = [1]) {
  const access = vi.fn(async (_user, projectId: number) => {
    if (!allowed.includes(projectId))
      throw new TRPCError({ code: "FORBIDDEN" });
  });
  const ctx = {
    user: { id: 7, role, totpEnabled: 1, mustChangePassword: 0 },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext;
  const api = createProjectStandardsRouter({
    assertProjectAccess: access,
    getAccessibleProjectIds: async () => allowed,
  }).createCaller(ctx);
  return { api, access, workshop: api.workshop };
}
beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  operations.length = 0;
  failAudit = false;
  rows.set(projects, [
    { id: 1, code: "SIN04" },
    { id: 2, code: "SIN02" },
  ]);
  rows.set(projectStandardsMatrices, []);
  rows.set(auditLog, []);
  rows.set(standardsAssessments, [{ corporate: true }]);
  rows.set(standardsPlans, [{ corporate: true }]);
  mocks.getDb.mockResolvedValue(fakeDb());
});
async function seeded() {
  const c = caller();
  await c.workshop.stage({ projectId: 1, expectedRevision: 0, source: "seed" });
  const draft = (await c.workshop.workspace({ projectId: 1 })).draft!;
  await c.workshop.confirm({
    projectId: 1,
    expectedRevision: 1,
    draftId: draft.id,
    confirmed: true,
  });
  return c;
}
describe("project workshop persistence and access", () => {
  it("browsing previews 47 rows as proposal but persists nothing or reads corporate ISO", async () => {
    const ws = await caller().workshop.workspace({ projectId: 1 });
    expect(ws.rows).toEqual(WORKSHOP_SEED);
    expect(ws.persisted).toBe(false);
    expect(ws.revision).toBe(0);
    expect(ws.origin?.status).toBe("PROPOSTA");
    expect(operations.every(op => op.kind === "select")).toBe(true);
    expect(
      operations.some(op =>
        [standardsAssessments, standardsPlans].includes(op.table)
      )
    ).toBe(false);
  });
  it("stages without replacing, requires explicit confirmation, then persists exactly 47 unique rows", async () => {
    const c = caller();
    await c.workshop.stage({
      projectId: 1,
      expectedRevision: 0,
      source: "seed",
    });
    const ws = await c.workshop.workspace({ projectId: 1 });
    expect(ws.persisted).toBe(false);
    expect(
      readWorkshop(rows.get(projectStandardsMatrices)![0].configJson).rows
    ).toEqual([]);
    await expect(
      c.workshop.confirm({
        projectId: 1,
        expectedRevision: 1,
        draftId: ws.draft!.id,
        confirmed: false as true,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await c.workshop.confirm({
      projectId: 1,
      expectedRevision: 1,
      draftId: ws.draft!.id,
      confirmed: true,
    });
    const saved = await c.workshop.workspace({ projectId: 1 });
    expect(saved.persisted).toBe(true);
    expect(saved.rows).toHaveLength(47);
    expect(saved.draft).toBeNull();
  });
  it("importing twice cannot duplicate or silently overwrite existing rows", async () => {
    const c = await seeded();
    await c.workshop.stage({
      projectId: 1,
      expectedRevision: 2,
      source: "seed",
    });
    const ws = await c.workshop.workspace({ projectId: 1 });
    expect(ws.rows).toHaveLength(47);
    await expect(
      c.workshop.confirm({
        projectId: 1,
        expectedRevision: 3,
        draftId: ws.draft!.id,
        confirmed: true,
      })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await c.workshop.confirm({
      projectId: 1,
      expectedRevision: 3,
      draftId: ws.draft!.id,
      confirmed: true,
      overwriteConfirmed: true,
    });
    expect((await c.workshop.workspace({ projectId: 1 })).rows).toHaveLength(
      47
    );
    expect(rows.get(projectStandardsMatrices)).toHaveLength(1);
  });
  it("requires confirmation to replace another draft and rejects stale draft IDs", async () => {
    const c = caller();
    await c.workshop.stage({
      projectId: 1,
      expectedRevision: 0,
      source: "seed",
    });
    const old = (await c.workshop.workspace({ projectId: 1 })).draft!.id;
    await expect(
      c.workshop.stage({ projectId: 1, expectedRevision: 1, source: "seed" })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await c.workshop.stage({
      projectId: 1,
      expectedRevision: 1,
      source: "seed",
      replaceDraftConfirmed: true,
    });
    await expect(
      c.workshop.confirm({
        projectId: 1,
        expectedRevision: 2,
        draftId: old,
        confirmed: true,
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it.each(["pm", "dono_obra", "raa"])(
    "%s may view but all workshop writes and legacy cell writes require Admin",
    async role => {
      const c = caller(role);
      expect((await c.workshop.workspace({ projectId: 1 })).canWrite).toBe(
        false
      );
      await expect(
        c.workshop.stage({ projectId: 1, expectedRevision: 0, source: "seed" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        c.workshop.saveRow({
          projectId: 1,
          expectedRevision: 0,
          row: WORKSHOP_SEED[0],
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        c.api.saveCell({
          projectId: 1,
          expectedRevision: 0,
          rowId: "interior-lighting",
          columnId: "standards",
          certificationId: null,
          certificationSystem: null,
          cell: emptyMatrixCell(),
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  );
  it.each(["ee", "observador", "user"])(
    "does not expand old read access to %s",
    async role => {
      const c = caller(role);
      await expect(
        c.workshop.workspace({ projectId: 1 })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(c.access).not.toHaveBeenCalled();
    }
  );
  it("checks project access for read, export, references, audit and writes before persistence", async () => {
    const c = caller();
    for (const method of ["workspace", "references", "history"] as const)
      await expect(c.workshop[method]({ projectId: 2 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    await expect(
      c.workshop.export({ projectId: 2, format: "csv" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      c.workshop.stage({ projectId: 2, expectedRevision: 0, source: "seed" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operations).toEqual([]);
  });
  it("audits old/new gapStatus, actor and revision, and rejects stale updates", async () => {
    const c = await seeded();
    const row = {
      ...WORKSHOP_SEED.find(row => row.id === "EN-01")!,
      gapStatus: "Aligned",
    };
    await c.workshop.saveRow({ projectId: 1, expectedRevision: 2, row });
    const event = rows.get(auditLog)!.at(-1);
    expect(event.userId).toBe(7);
    expect(JSON.parse(event.oldValue)).toMatchObject({
      attributeId: "EN-01",
      gapStatus: "Gap",
      revision: 2,
    });
    expect(JSON.parse(event.newValue)).toMatchObject({
      gapStatus: "Aligned",
      revision: 3,
    });
    await expect(
      c.workshop.saveRow({ projectId: 1, expectedRevision: 2, row })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("keeps legacy config/cells byte-for-byte and legacy writes preserve the workshop namespace", async () => {
    const config = JSON.stringify(defaultMatrixConfig("SIN04"));
    const cells = JSON.stringify({
      "interior-lighting:standards": {
        ...emptyMatrixCell(),
        evidence: "Existing evidence",
      },
    });
    rows
      .get(projectStandardsMatrices)!
      .push({
        projectId: 1,
        configJson: config,
        cellsJson: cells,
        revision: 0,
      });
    const c = await seeded();
    const saved = rows.get(projectStandardsMatrices)![0];
    const { [WORKSHOP_KEY]: workshop, ...legacy } = JSON.parse(
      saved.configJson
    );
    expect(JSON.stringify(legacy)).toBe(config);
    expect(saved.cellsJson).toBe(cells);
    expect(
      storedMatrix(saved, "SIN04").cells["interior-lighting:standards"].evidence
    ).toBe("Existing evidence");
    await c.api.configure({
      projectId: 1,
      expectedRevision: 2,
      config: defaultMatrixConfig("SIN04"),
    });
    expect(
      JSON.parse(rows.get(projectStandardsMatrices)![0].configJson)[
        WORKSHOP_KEY
      ]
    ).toEqual(workshop);
  });
  it("rolls back both data and revision when auditing fails", async () => {
    const c = await seeded();
    const before = structuredClone(rows.get(projectStandardsMatrices));
    failAudit = true;
    await expect(
      c.workshop.saveRow({
        projectId: 1,
        expectedRevision: 2,
        row: { ...WORKSHOP_SEED[0], gapStatus: "Aligned" },
      })
    ).rejects.toThrow("Audit failed");
    expect(rows.get(projectStandardsMatrices)).toEqual(before);
  });
  it("does not edit the unpersisted preview, and corrupted JSON fails closed", async () => {
    await expect(
      caller().workshop.saveRow({
        projectId: 1,
        expectedRevision: 0,
        row: WORKSHOP_SEED[0],
      })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(() => readWorkshop("invalid")).toThrow();
  });
});
