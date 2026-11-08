import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("../shared/project-standards-technical", () => ({
  TECHNICAL_MATRIX_ROWS: [
    { id: "tech-mock-switchgear", area: "eletrico", label: "Quadro sintético" },
  ],
  technicalMatrixRowLabel: (id: string, lang: string) =>
    id === "tech-mock-switchgear"
      ? lang === "en"
        ? "Synthetic switchgear"
        : "Quadro sintético"
      : undefined,
  technicalMatrixChecks: () => [],
}));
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
} from "../drizzle/schema";
import {
  createProjectStandardsRouter,
  reconcileMatrixCells,
  storedMatrix,
  validateMatrixCell,
} from "./project-standards-router";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixRowLabel,
  orangeReference,
  projectMatrixClient,
  scopeMatrixClientConfig,
  type MatrixConfig,
} from "../shared/project-standards-matrix";
import type { MatrixNumericRequirement } from "../shared/project-standards-constraints";

const data = new Map<any, any[]>();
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
          limit: () => query,
          then: (resolve: any, reject: any) => {
            operations.push({ table, kind: "select" });
            const rows = (data.get(table) || [])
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
            return Promise.resolve(rows).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    update: (table: any) => ({
      set: (values: any) => ({
        where: async (condition: any) => {
          operations.push({ table, kind: "update" });
          (data.get(table) || [])
            .filter(row => matches(row, condition))
            .forEach(row => Object.assign(row, values));
        },
      }),
    }),
    insert: (table: any) => ({
      values: async (values: any) => {
        if (table === auditLog && failAudit) throw new Error("Audit failed");
        operations.push({ table, kind: "insert" });
        data.get(table)!.push({ ...values });
      },
    }),
    transaction: async (callback: any) => {
      const snapshot = new Map(
        Array.from(data, ([table, rows]) => [
          table,
          rows.map(row => ({ ...row })),
        ])
      );
      try {
        return await callback(db);
      } catch (error) {
        snapshot.forEach((rows, table) => data.set(table, rows));
        throw error;
      }
    },
  };
  return db;
}
function caller(role = "admin", allowed = [1, 2, 4]) {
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
function cellInput(projectId = 1, columnId = "standards") {
  return {
    projectId,
    expectedRevision: 0,
    rowId: "bms",
    columnId,
    certificationId: null,
    certificationSystem: null,
    cell: emptyMatrixCell(),
  };
}
function numeric(
  overrides: Partial<MatrixNumericRequirement> = {}
): MatrixNumericRequirement {
  return {
    id: "synthetic-only",
    metric: "mock-content",
    label: "Synthetic mock indicator",
    operator: "min",
    value: 20,
    unit: "%",
    scope: "mock project scope",
    basis: "mock mass basis",
    reference: "Synthetic test document R1 (not a real standard)",
    sourceUrl: "https://example.org/mock-source",
    confirmed: true,
    ...overrides,
  };
}
function saved(
  projectId: number,
  config: MatrixConfig,
  cells: Record<string, unknown> = {},
  revision = 0
) {
  const row = {
    projectId,
    configJson: JSON.stringify(config),
    cellsJson: JSON.stringify(cells),
    revision,
    updatedAt: 123,
  };
  data.get(projectStandardsMatrices)!.push(row);
  return row;
}
function legacyOrange() {
  const config = defaultMatrixConfig();
  config.columns.push({ id: "orange", label: "Orange", kind: "client" });
  return config;
}
beforeEach(() => {
  vi.clearAllMocks();
  data.clear();
  operations.length = 0;
  failAudit = false;
  data.set(projects, [
    { id: 1, code: "SIN01" },
    { id: 2, code: "SIN02" },
    { id: 4, code: "SIN04" },
  ]);
  data.set(projectStandardsMatrices, []);
  data.set(leedCertifications, []);
  data.set(auditLog, []);
  mocks.getDb.mockResolvedValue(fakeDb());
});

describe("project-specific matrix clients", () => {
  it.each([
    ["SIN04", "orange"],
    ["SIN02", "nscale"],
    ["SIN01", null],
    ["SIN03", null],
    [undefined, null],
  ])("maps %s to %s without a global client", (code, expected) => {
    expect(projectMatrixClient(code)).toBe(expected);
    expect(
      defaultMatrixConfig(code)
        .columns.filter(c => c.kind === "client")
        .map(c => c.id)
    ).toEqual(expected ? [expected] : []);
    expect(defaultMatrixConfig(code).columns.some(c => c.kind === "iso")).toBe(
      false
    );
  });
  it("recognizes known clients by id or exact label and keeps custom / ISO / LEED selections", () => {
    const config = legacyOrange();
    config.includeLeed = false;
    config.columns.push(
      { id: "old-tenant", label: "NSCALE", kind: "client" },
      { id: "custom-client", label: "Approved custom client", kind: "client" },
      {
        id: "iso-50001",
        label: "ISO 50001",
        kind: "iso",
        standardId: "iso-50001",
      }
    );
    const scoped = scopeMatrixClientConfig(config, "SIN02");
    expect(scoped.columns.map(c => c.id)).toEqual([
      "standards",
      "directives",
      "custom-client",
      "iso-50001",
      "old-tenant",
    ]);
    expect(scoped.includeLeed).toBe(false);
    expect(scoped.columns.find(c => c.id === "old-tenant")?.label).toBe(
      "NSCALE"
    );
    expect(config.columns.some(c => c.id === "orange")).toBe(true);
  });
  it("never reuses a contradictory client's evidence key for a different client", () => {
    const config = defaultMatrixConfig();
    config.columns.push({ id: "nscale", label: "Orange", kind: "client" });
    const scoped = scopeMatrixClientConfig(config, "SIN02");
    expect(scoped.columns.find(c => c.label === "NSCALE")?.id).toBe(
      "nscale-project-1"
    );
    expect(scoped.columns.some(c => c.id === "nscale")).toBe(false);
  });
  it("adds only new tech-* rows to legacy configs, without resurrecting removed original rows", () => {
    const config = legacyOrange();
    config.rows = config.rows.filter(
      r => r.id !== "tech-mock-switchgear" && r.id !== "bms"
    );
    const scoped = scopeMatrixClientConfig(config, "SIN02");
    expect(scoped.rows.some(r => r.id === "tech-mock-switchgear")).toBe(true);
    expect(scoped.rows.some(r => r.id === "bms")).toBe(false);
    expect(scopeMatrixClientConfig(scoped, "SIN02")).toEqual(scoped);
    const technical = scoped.rows.find(r => r.id === "tech-mock-switchgear")!;
    expect(matrixRowLabel(technical, "en")).toBe("Synthetic switchgear");
    expect(matrixRowLabel({ ...technical, label: "Custom label" }, "en")).toBe(
      "Custom label"
    );
  });
  it("returns Orange references only for SIN04", () => {
    const row = defaultMatrixConfig().rows.find(r => r.id === "concrete")!;
    expect(orangeReference(row, "SIN04", "pt")?.ids).toBe("311");
    for (const code of ["SIN01", "SIN02", "SIN03"])
      expect(orangeReference(row, code, "pt")).toBeNull();
  });
  it("loads legacy Orange as hidden data, never reassigning evidence to NSCALE or writing during browsing", async () => {
    const oldCell = {
      ...emptyMatrixCell(),
      evidence: "Original Orange evidence only",
      updatedBy: 5,
      updatedAt: 100,
    };
    const row = saved(2, legacyOrange(), { "bms:orange": oldCell });
    const original = row.configJson;
    const workspace = await caller().api.workspace({ projectId: 2 });
    expect(
      workspace.config.columns.filter(c => c.kind === "client").map(c => c.id)
    ).toEqual(["nscale"]);
    expect(workspace.cells["bms:orange"]).toEqual(oldCell);
    expect(workspace.cells["bms:nscale"]).toBeUndefined();
    expect(row.configJson).toBe(original);
    expect(operations.every(op => op.kind === "select")).toBe(true);
  });
  it("uses the real project code for workspace and refuses caller-supplied projectCode", async () => {
    expect(
      (await caller().api.workspace({ projectId: 4 })).config.columns.find(
        c => c.kind === "client"
      )?.id
    ).toBe("orange");
    expect(
      (await caller().api.workspace({ projectId: 1 })).config.columns.some(
        c => c.kind === "client"
      )
    ).toBe(false);
    await expect(
      caller().api.workspace({ projectId: 2, projectCode: "SIN04" } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("configures with the DB code and preserves hidden Orange evidence", async () => {
    saved(2, legacyOrange(), {
      "bms:orange": {
        ...emptyMatrixCell(),
        evidence: "Preserved Orange original",
      },
    });
    await caller().api.configure({
      projectId: 2,
      expectedRevision: 0,
      config: legacyOrange(),
    });
    const workspace = await caller().api.workspace({ projectId: 2 });
    expect(workspace.config.columns.some(c => c.id === "orange")).toBe(false);
    expect(workspace.config.columns.some(c => c.id === "nscale")).toBe(true);
    expect(workspace.cells["bms:orange"].evidence).toBe(
      "Preserved Orange original"
    );
    expect(workspace.cells["bms:nscale"]).toBeUndefined();
  });
  it("rejects saving a legacy Orange column outside SIN04 before cell validation", async () => {
    saved(2, legacyOrange(), {
      "bms:orange": { ...emptyMatrixCell(), evidence: "Untouched" },
    });
    await expect(
      caller().api.saveCell({
        ...cellInput(2, "orange"),
        cell: { ...emptyMatrixCell(), sourceUrl: "http://127.0.0.1/secret" },
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(operations.every(op => op.kind === "select")).toBe(true);
    expect(data.get(auditLog)).toEqual([]);
  });
  it("allows Orange only for SIN04 and NSCALE for SIN02, without inventing a specification", async () => {
    await caller().api.saveCell(cellInput(4, "orange"));
    await caller().api.saveCell(cellInput(2, "nscale"));
    const workspace = await caller().api.workspace({ projectId: 2 });
    expect(workspace.cells["bms:nscale"].requirement).toBe("");
    expect(workspace.cells["bms:nscale"].numericRequirements).toBeUndefined();
    expect(workspace.cells["bms:nscale"].humanReviewed).toBe(false);
  });
  it("loads before validation so obsolete Orange-only column metadata cannot reject another project", () => {
    const config = legacyOrange();
    config.columns[config.columns.length - 1] = {
      id: "orange",
      label: "Orange",
      kind: "iso",
      standardId: "iso-unknown",
    };
    expect(
      storedMatrix(
        { configJson: JSON.stringify(config), cellsJson: "{}" },
        "SIN02"
      ).config.columns.some(c => c.id === "orange")
    ).toBe(false);
  });
  it("makes added tech rows usable for both cell saves and elementDocuments in legacy matrices", async () => {
    const config = legacyOrange();
    config.rows = config.rows.filter(r => r.id !== "tech-mock-switchgear");
    saved(2, config);
    const c = caller();
    await c.api.saveCell({ ...cellInput(2), rowId: "tech-mock-switchgear" });
    expect(
      (await c.api.workspace({ projectId: 2 })).cells[
        "tech-mock-switchgear:standards"
      ]
    ).toBeDefined();
    expect(
      (
        await c.api.elementDocuments({
          projectId: 2,
          rowId: "tech-mock-switchgear",
        })
      ).materials
    ).toEqual([]);
  });
});

describe("numeric cell persistence and existing security boundaries", () => {
  it("validates stored numeric sources without requiring new fields in old JSON", () => {
    const configJson = JSON.stringify(defaultMatrixConfig());
    expect(
      storedMatrix(
        {
          configJson,
          cellsJson: JSON.stringify({ "bms:standards": emptyMatrixCell() }),
        },
        "SIN01"
      ).cells["bms:standards"]
    ).not.toHaveProperty("numericRequirements");
    expect(() =>
      storedMatrix(
        {
          configJson,
          cellsJson: JSON.stringify({
            "bms:standards": {
              ...emptyMatrixCell(),
              numericRequirements: [
                numeric({ sourceUrl: "https://localhost/mock" }),
              ],
            },
          }),
        },
        "SIN01"
      )
    ).toThrow("Matriz guardada inválida");
  });
  it("saves and audits structured requirements without creating certification or human review", async () => {
    const c = caller("admin");
    await c.api.saveCell({
      ...cellInput(),
      cell: { ...emptyMatrixCell(), numericRequirements: [numeric()] },
    });
    const workspace = await c.api.workspace({ projectId: 1 });
    expect(workspace.cells["bms:standards"]).toMatchObject({
      numericRequirements: [numeric()],
      humanReviewed: false,
      status: "to_define",
      updatedBy: 7,
    });
    expect(workspace.revision).toBe(1);
    expect(data.get(auditLog)).toHaveLength(1);
    const after = JSON.parse(data.get(auditLog)![0].newValue);
    expect(after.cell.numericRequirements).toEqual([numeric()]);
  });
  it("preserves optional requirements when a legacy editor omits them and clears only with []", async () => {
    const c = caller();
    await c.api.saveCell({
      ...cellInput(),
      cell: { ...emptyMatrixCell(), numericRequirements: [numeric()] },
    });
    await c.api.saveCell({
      ...cellInput(),
      expectedRevision: 1,
      cell: { ...emptyMatrixCell(), evidence: "Text only edit" },
    });
    expect(
      (await c.api.workspace({ projectId: 1 })).cells["bms:standards"]
        .numericRequirements
    ).toEqual([numeric()]);
    await c.api.saveCell({
      ...cellInput(),
      expectedRevision: 2,
      cell: { ...emptyMatrixCell(), numericRequirements: [] },
    });
    expect(
      (await c.api.workspace({ projectId: 1 })).cells["bms:standards"]
        .numericRequirements
    ).toEqual([]);
  });
  it.each([
    "https://localhost",
    "https://127.0.0.1",
    "https://10.0.0.1",
    "https://metadata.google.internal",
    "https://user:pass@example.org/mock",
  ])(
    "uses the existing external source validator for numeric URL %s",
    async sourceUrl => {
      await expect(
        caller().api.saveCell({
          ...cellInput(),
          cell: {
            ...emptyMatrixCell(),
            numericRequirements: [numeric({ sourceUrl })],
          },
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(data.get(projectStandardsMatrices)).toEqual([]);
    }
  );
  it("confirmed is not a substitute for human review, evidence and source on verified cells", () => {
    expect(() =>
      validateMatrixCell({
        ...emptyMatrixCell(),
        status: "verified",
        numericRequirements: [numeric()],
      })
    ).toThrow();
    expect(
      validateMatrixCell({
        ...emptyMatrixCell(),
        humanReviewed: true,
        numericRequirements: [numeric()],
      }).humanReviewed
    ).toBe(false);
  });
  it("invalidates numeric applicability when the row or column definition changes, but not when hidden", () => {
    const previous = defaultMatrixConfig();
    const next = structuredClone(previous);
    next.rows.find(r => r.id === "bms")!.label = "New BMS definition";
    const cells = {
      "bms:standards": {
        ...emptyMatrixCell(),
        numericRequirements: [numeric()],
      },
    };
    expect(
      reconcileMatrixCells(previous, next, cells)["bms:standards"]
        .numericRequirements![0].confirmed
    ).toBe(false);
    next.rows = previous.rows.filter(r => r.id !== "bms");
    expect(
      reconcileMatrixCells(previous, next, cells)["bms:standards"]
        .numericRequirements![0].confirmed
    ).toBe(true);
  });
  it.each(["ee", "ee_partner", "rap", "observador", "user", "caa"])(
    "blocks %s before project access or DB lookup",
    async role => {
      const c = caller(role);
      await expect(c.api.workspace({ projectId: 1 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(c.api.saveCell(cellInput())).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(c.access).not.toHaveBeenCalled();
      expect(operations).toEqual([]);
    }
  );
  it("keeps RAA read-only and project grants enforced", async () => {
    const readonly = caller("raa");
    expect((await readonly.api.workspace({ projectId: 2 })).canWrite).toBe(
      false
    );
    await expect(readonly.api.saveCell(cellInput(2))).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const denied = caller("admin", [1]);
    operations.length = 0;
    await expect(denied.api.saveCell(cellInput(2))).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(operations).toEqual([]);
  });
  it("preserves optimistic revisions and rolls back numeric writes on audit failure", async () => {
    const c = caller();
    await c.api.saveCell({
      ...cellInput(),
      cell: { ...emptyMatrixCell(), numericRequirements: [numeric()] },
    });
    await expect(c.api.saveCell(cellInput())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    failAudit = true;
    await expect(
      c.api.saveCell({
        ...cellInput(),
        expectedRevision: 1,
        cell: { ...emptyMatrixCell(), numericRequirements: [] },
      })
    ).rejects.toThrow("Audit failed");
    expect(
      (await c.api.workspace({ projectId: 1 })).cells["bms:standards"]
        .numericRequirements
    ).toEqual([numeric()]);
    expect(data.get(projectStandardsMatrices)![0].revision).toBe(1);
  });
});
