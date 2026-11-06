import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { readFileSync } from "node:fs";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
  and: (...conditions: any[]) => ({ conditions }),
}));
import {
  projects,
  projectStandardsMatrices,
  leedCertifications,
  auditLog,
  standardsAssessments,
  standardsPlans,
} from "../drizzle/schema";
import {
  createProjectStandardsRouter,
  storedMatrix,
  validateMatrixCell,
  validateMatrixConfig,
} from "./project-standards-router";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixLeedColumnKey,
  orangeReference,
} from "../shared/project-standards-matrix";

const rows = new Map<any, any[]>();
const operations: { table: any; kind: string }[] = [];
let failAudit = false;
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.conditions)
    return condition.conditions.every((c: any) => matches(row, c));
  return row[condition.column.name] === condition.value;
}
function fakeDb() {
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any;
        const query: any = {
          where: (value: any) => {
            condition = value;
            return query;
          },
          for: () => query,
          orderBy: () => query,
          then: (resolve: any, reject: any) => {
            operations.push({ table, kind: "select" });
            const data = (rows.get(table) || [])
              .filter(row => matches(row, condition))
              .map(row =>
                fields
                  ? Object.fromEntries(
                      Object.entries(fields).map(([name, column]: any) => [
                        name,
                        row[column.name],
                      ])
                    )
                  : { ...row }
              );
            return Promise.resolve(data).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    update: (table: any) => ({
      set: (values: any) => ({
        where: async (condition: any) => {
          operations.push({ table, kind: "update" });
          (rows.get(table) || [])
            .filter(row => matches(row, condition))
            .forEach(row => Object.assign(row, values));
        },
      }),
    }),
    insert: (table: any) => ({
      values: async (values: any) => {
        if (table === auditLog && failAudit) throw new Error("Audit failed");
        operations.push({ table, kind: "insert" });
        rows.get(table)!.push({ ...values });
      },
    }),
    transaction: async (callback: any) => {
      const snapshot = new Map(
        Array.from(rows, ([table, data]) => [
          table,
          data.map(row => ({ ...row })),
        ])
      );
      try {
        return await callback(db);
      } catch (e) {
        snapshot.forEach((data, table) => rows.set(table, data));
        throw e;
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
  const context = {
    user: { id: 7, role, name: "QA", totpEnabled: 1, mustChangePassword: 0 },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext;
  return {
    api: createProjectStandardsRouter({
      assertProjectAccess: access,
      getAccessibleProjectIds: async () => allowed,
    }).createCaller(context),
    access,
  };
}
const cellInput = () => ({
  projectId: 1,
  expectedRevision: 0,
  rowId: "interior-lighting",
  columnId: "standards",
  certificationId: null,
  certificationSystem: null,
  cell: emptyMatrixCell(),
});
beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  operations.length = 0;
  failAudit = false;
  rows.set(projects, [
    { id: 1, code: "SIN01" },
    { id: 2, code: "SIN02" },
  ]);
  rows.set(projectStandardsMatrices, []);
  rows.set(leedCertifications, []);
  rows.set(auditLog, []);
  rows.set(standardsAssessments, [
    { id: 50, projectId: null, status: "verified" },
  ]);
  rows.set(standardsPlans, [{ id: 51, selected: true }]);
  mocks.getDb.mockResolvedValue(fakeDb());
});
describe("project Standards matrix", () => {
  it("starts with LED, BMS, concrete and separate areas; browsing writes nothing", async () => {
    const ws = await caller().api.workspace({ projectId: 1 });
    expect(ws.config.rows.map(row => row.id)).toEqual(
      expect.arrayContaining([
        "interior-lighting",
        "bms",
        "concrete",
        "rainwater",
        "waste",
      ])
    );
    expect(ws.cells).toEqual({});
    expect(ws.revision).toBe(0);
    expect(operations.every(op => op.kind === "select")).toBe(true);
    expect(
      operations.some(op =>
        [standardsAssessments, standardsPlans].includes(op.table)
      )
    ).toBe(false);
  });
  it.each(["ee", "ee_partner", "rap", "observador", "user"])(
    "blocks %s before project lookup",
    async role => {
      const c = caller(role);
      await expect(c.api.workspace({ projectId: 1 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(c.access).not.toHaveBeenCalled();
      expect(operations).toEqual([]);
    }
  );
  it("does not allow a user from one project to read or modify another", async () => {
    const c = caller();
    await expect(c.api.workspace({ projectId: 2 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      c.api.configure({
        projectId: 2,
        expectedRevision: 0,
        config: defaultMatrixConfig(),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operations).toEqual([]);
  });
  it.each(["pm", "dono_obra", "raa"])(
    "only Admin may configure columns; %s cannot",
    async role => {
      await expect(
        caller(role).api.configure({
          projectId: 1,
          expectedRevision: 0,
          config: defaultMatrixConfig(),
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  );
  it("RAA reads the matrix but cannot change a cell", async () => {
    const c = caller("raa");
    expect((await c.api.workspace({ projectId: 1 })).canWrite).toBe(false);
    await expect(c.api.saveCell(cellInput())).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
  it("saves selected ISO 50001 and 14001 for one project and reopens them without modifying corporate ISO", async () => {
    const c = caller();
    const config = defaultMatrixConfig();
    config.columns.push(
      {
        id: "iso-50001",
        standardId: "iso-50001",
        kind: "iso",
        label: "ISO 50001",
      },
      {
        id: "iso-14001",
        standardId: "iso-14001",
        kind: "iso",
        label: "ISO 14001",
      }
    );
    await c.api.configure({ projectId: 1, expectedRevision: 0, config });
    expect(
      (await c.api.workspace({ projectId: 1 })).config.columns.map(c => c.id)
    ).toContain("iso-50001");
    expect(rows.get(projectStandardsMatrices)).toHaveLength(1);
    expect(rows.get(standardsAssessments)![0].status).toBe("verified");
    expect(
      operations
        .filter(op => op.kind !== "select")
        .every(op => [projectStandardsMatrices, auditLog].includes(op.table))
    ).toBe(true);
  });
  it.each(["admin", "pm", "dono_obra"])(
    "%s can save and reopen a cell with partial information",
    async role => {
      const c = caller(role);
      const input = cellInput();
      input.cell.requirement = "Requirements pending review";
      await c.api.saveCell(input);
      const ws = await c.api.workspace({ projectId: 1 });
      expect(ws.cells["interior-lighting:standards"].requirement).toBe(
        input.cell.requirement
      );
      expect(ws.cells["interior-lighting:standards"].status).toBe("to_define");
      expect(ws.revision).toBe(1);
    }
  );
  it("does not lose hidden column evidence when Admin changes visibility", async () => {
    const c = caller();
    const input = cellInput();
    input.cell.evidence = "Existing document";
    await c.api.saveCell(input);
    const config = defaultMatrixConfig();
    config.columns = config.columns.filter(col => col.id !== "standards");
    await c.api.configure({ projectId: 1, expectedRevision: 1, config });
    expect(
      (await c.api.workspace({ projectId: 1 })).cells[
        "interior-lighting:standards"
      ].evidence
    ).toBe("Existing document");
  });
  it("rejects stale saves, unknown rows and unsafe sources", async () => {
    const c = caller();
    await c.api.saveCell(cellInput());
    await expect(c.api.saveCell(cellInput())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      c.api.saveCell({ ...cellInput(), expectedRevision: 1, rowId: "foreign" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(() =>
      validateMatrixCell({
        ...emptyMatrixCell(),
        sourceUrl: "http://127.0.0.1/secret",
      })
    ).toThrow();
  });
  it("verified is a separate human decision requiring requirement, evidence and source", () => {
    expect(() =>
      validateMatrixCell({ ...emptyMatrixCell(), status: "verified" })
    ).toThrow();
    expect(
      validateMatrixCell({
        ...emptyMatrixCell(),
        status: "verified",
        humanReviewed: true,
        requirement: "Reviewed product requirement",
        evidence: "Project technical evidence",
        sourceUrl: "https://example.com/datasheet",
      }).status
    ).toBe("verified");
    expect(() =>
      validateMatrixCell({
        ...emptyMatrixCell(),
        status: "not_applicable",
        gap: "",
      })
    ).toThrow();
  });
  it("uses only the project's active LEED version, never an archived or another project's scorecard", async () => {
    rows.set(leedCertifications, [
      { id: 10, projectId: 1, status: "archived", leedSystem: "v3" },
      { id: 11, projectId: 1, status: "active", leedSystem: "LEED v4 BD+C" },
      { id: 12, projectId: 2, status: "active", leedSystem: "LEED v5" },
    ]);
    const c = caller();
    expect((await c.api.workspace({ projectId: 1 })).leed!.id).toBe(11);
    await c.api.saveCell({
      ...cellInput(),
      columnId: "leed",
      certificationId: 11,
      certificationSystem: "LEED v4 BD+C",
    });
    expect(
      (await c.api.workspace({ projectId: 1 })).cells[
        `interior-lighting:${matrixLeedColumnKey(11, "LEED v4 BD+C")}`
      ]
    ).toBeDefined();
    rows.get(leedCertifications)![1].leedSystem = "LEED v4.1 BD+C";
    await expect(
      c.api.saveCell({
        ...cellInput(),
        expectedRevision: 1,
        columnId: "leed",
        certificationId: 11,
        certificationSystem: "LEED v4 BD+C",
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      (await c.api.workspace({ projectId: 1 })).cells[
        `interior-lighting:${matrixLeedColumnKey(11, "LEED v4.1 BD+C")}`
      ]
    ).toBeUndefined();
  });
  it("refuses LEED decisions without a configured certification", async () => {
    await expect(
      caller().api.saveCell({ ...cellInput(), columnId: "leed" })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("rolls back the write if the audit fails", async () => {
    failAudit = true;
    await expect(caller().api.saveCell(cellInput())).rejects.toThrow(
      "Audit failed"
    );
    expect(rows.get(projectStandardsMatrices)).toEqual([]);
  });
  it("keeps Orange provenance separate from Amazon and exclusive to SIN04", () => {
    const config = defaultMatrixConfig();
    const led = config.rows.find(row => row.id === "interior-lighting")!;
    expect(orangeReference(led, "SIN02", "pt")).toBeNull();
    const concrete = orangeReference(
      config.rows.find(row => row.id === "concrete")!,
      "SIN04",
      "pt"
    )!;
    expect(concrete.ids).toBe("311");
    expect(concrete.scope).toContain("Resumo interno");
    expect(concrete.text).toContain("não estabelece um limiar");
    expect(
      orangeReference(
        config.rows.find(row => row.id === "rainwater")!,
        "SIN02",
        "pt"
      )
    ).toBeNull();
    expect(
      orangeReference(
        config.rows.find(row => row.id === "rainwater")!,
        "SIN04",
        "pt"
      )!.text
    ).toContain("SIN04");
  });
  it("fails safely on corrupt configuration instead of silently discarding stored data", () => {
    expect(() =>
      storedMatrix({ configJson: "invalid", cellsJson: "{}" })
    ).toThrow();
    const config = defaultMatrixConfig();
    config.columns.push({
      id: "iso-unknown",
      standardId: "iso-unknown",
      label: "ISO unknown",
      kind: "iso",
    });
    expect(() => validateMatrixConfig(config)).toThrow();
  });
  it("project view is the matrix only and the corporate view remains a separate component", () => {
    const page = readFileSync(
      new URL("../client/src/pages/Standards.tsx", import.meta.url),
      "utf8"
    );
    const projectBlock = page.slice(
      page.indexOf("function ProjectStandardsWorkspace"),
      page.indexOf("function CorporateStandardsWorkspace")
    );
    expect(projectBlock).toContain("<ProjectStandardsMatrix");
    expect(projectBlock).not.toContain("<StandardsRegister");
    expect(page).toContain('<CorporateStandardsWorkspace key="corporate"');
  });
});

import { matrixHasMatch } from "../shared/project-standards-matrix";
import { reconcileMatrixCells } from "./project-standards-router";
describe("requirement cross matrix", () => {
  it("marks LED/ISO 50001 and concrete/ISO 14001 relations without approving either", () => {
    const config = defaultMatrixConfig();
    const empty = emptyMatrixCell();
    expect(
      matrixHasMatch(
        config.rows.find(r => r.id === "interior-lighting")!,
        {
          id: "iso-50001",
          standardId: "iso-50001",
          kind: "iso",
          label: "ISO 50001",
        },
        empty,
        "SIN02",
        true
      )
    ).toBe(true);
    expect(
      matrixHasMatch(
        config.rows.find(r => r.id === "concrete")!,
        {
          id: "iso-14001",
          standardId: "iso-14001",
          kind: "iso",
          label: "ISO 14001",
        },
        empty,
        "SIN02",
        true
      )
    ).toBe(true);
    expect(empty.status).toBe("to_define");
    expect(empty.humanReviewed).toBe(false);
  });
  it("does not invent a concrete energy requirement or a LED Orange requirement", () => {
    const config = defaultMatrixConfig();
    expect(
      matrixHasMatch(
        config.rows.find(r => r.id === "concrete")!,
        {
          id: "iso-50001",
          standardId: "iso-50001",
          kind: "iso",
          label: "ISO 50001",
        },
        emptyMatrixCell(),
        "SIN02",
        true
      )
    ).toBe(false);
    expect(
      matrixHasMatch(
        config.rows.find(r => r.id === "interior-lighting")!,
        { id: "orange", kind: "client", label: "Orange" },
        emptyMatrixCell(),
        "SIN02",
        true
      )
    ).toBe(false);
  });
  it("allows explicitly recorded technical requirements but respects non-applicability", () => {
    const row = defaultMatrixConfig().rows[0];
    const column = {
      id: "technical",
      kind: "standard" as const,
      label: "Technical",
    };
    expect(matrixHasMatch(row, column, emptyMatrixCell(), "SIN02", true)).toBe(
      false
    );
    expect(
      matrixHasMatch(
        row,
        column,
        { ...emptyMatrixCell(), requirement: "Recorded technical requirement" },
        "SIN02",
        true
      )
    ).toBe(true);
    expect(
      matrixHasMatch(
        row,
        column,
        {
          ...emptyMatrixCell(),
          requirement: "Recorded requirement",
          status: "not_applicable",
        },
        "SIN02",
        true
      )
    ).toBe(false);
  });
  it("reopens human verification when a row or version definition changes, not when hidden", () => {
    const previous = defaultMatrixConfig();
    const next = structuredClone(previous);
    next.rows[0].label = "Different product";
    const cells = {
      "interior-lighting:standards": {
        ...emptyMatrixCell(),
        status: "verified" as const,
        humanReviewed: true,
      },
    };
    expect(
      reconcileMatrixCells(previous, next, cells)["interior-lighting:standards"]
        .status
    ).toBe("under_review");
    next.rows = previous.rows.slice(1);
    expect(
      reconcileMatrixCells(previous, next, cells)["interior-lighting:standards"]
        .status
    ).toBe("verified");
  });
});
