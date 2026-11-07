import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
}));
import {
  auditLog,
  projects,
  projectStandardsMatrices,
  leedCertifications,
} from "../drizzle/schema";
import { createProjectStandardsRouter } from "./project-standards-router";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixLeedColumnKey,
} from "../shared/project-standards-matrix";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
import {
  projectReferenceContentSchema,
  type ProjectReferenceContent,
} from "../shared/project-standards-definitions";
const data = new Map<any, any[]>();
let auditFailure = false;
const content = (): ProjectReferenceContent => ({
  scope: "Âmbito de ensaio, sem requisitos reais",
  reference: "FIXTURE R1",
  checks: [
    {
      id: "fixture-check",
      title: "Verificação de ensaio",
      detail: "Informação sintética revista para este projeto.",
      reference: "FIXTURE §1",
      documents: ["Documento de ensaio"],
    },
  ],
  sources: [
    { title: "Fonte de ensaio", url: "https://example.org/project-definition" },
  ],
  documents: [],
});
function database() {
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
          then: (resolve: any, reject: any) =>
            Promise.resolve(
              (data.get(table) || [])
                .filter(
                  row =>
                    !condition || row[condition.column.name] === condition.value
                )
                .map(row =>
                  fields
                    ? Object.fromEntries(
                        Object.entries(fields).map(([name, column]: any) => [
                          name,
                          row[column.name],
                        ])
                      )
                    : { ...row }
                )
            ).then(resolve, reject),
        };
        return query;
      },
    }),
    update: (table: any) => ({
      set: (values: any) => ({
        where: async (condition: any) =>
          (data.get(table) || [])
            .filter(row => row[condition.column.name] === condition.value)
            .forEach(row => Object.assign(row, values)),
      }),
    }),
    insert: (table: any) => ({
      values: async (values: any) => {
        if (table === auditLog && auditFailure)
          throw Error("fixture audit failure");
        data.get(table)!.push({ ...values });
      },
    }),
    transaction: async (callback: any) => {
      const snapshot = new Map(
        Array.from(data, ([table, rows]) => [table, structuredClone(rows)])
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
function caller(role = "admin", allowed = [2, 4]) {
  return createProjectStandardsRouter({
    assertProjectAccess: async (_user, projectId) => {
      if (!allowed.includes(projectId))
        throw new TRPCError({ code: "FORBIDDEN" });
    },
    getAccessibleProjectIds: async () => allowed,
  }).createCaller({
    user: { id: 9, role, totpEnabled: 1, mustChangePassword: 0 },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext);
}
const input = (projectId = 4) => ({
  projectId,
  expectedRevision: 0,
  rowId: "bms",
  columnId: "standards",
  certificationId: null,
  certificationSystem: null,
  language: "pt" as const,
  content: content(),
});
beforeEach(() => {
  vi.clearAllMocks();
  auditFailure = false;
  data.clear();
  data.set(projects, [
    { id: 2, code: "SIN02" },
    { id: 4, code: "SIN04" },
  ]);
  data.set(projectStandardsMatrices, []);
  data.set(leedCertifications, []);
  data.set(auditLog, []);
  mocks.getDb.mockResolvedValue(database());
});
describe("project definitions Admin-only persisted metadata", () => {
  it.each(["pm", "dono_obra", "raa"])(
    "blocks reference definition changes from %s without database writes",
    async role => {
      await expect(caller(role).saveReference(input())).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(mocks.getDb).not.toHaveBeenCalled();
      expect(data.get(projectStandardsMatrices)).toEqual([]);
    }
  );
  it("saves and reopens only the same project's locale using the existing matrix table", async () => {
    const api = caller();
    await api.saveReference(input());
    const workspace = await api.workspace({ projectId: 4 });
    expect(
      workspace.config.referenceDefinitions?.["bms:standards"]?.pt
    ).toEqual(content());
    expect(
      (await api.workspace({ projectId: 2 })).config.referenceDefinitions
    ).toBeUndefined();
    expect(data.get(projectStandardsMatrices)).toHaveLength(1);
    expect(
      workspace.config.columns.some(column => column.id === "orange")
    ).toBe(true);
    expect(
      (await api.workspace({ projectId: 2 })).config.columns.some(
        column => column.id === "nscale"
      )
    ).toBe(true);
    const summary = compileMatrixRowNeeds({
      row: workspace.config.rows.find(row => row.id === "bms")!,
      columns: [{ id: "standards", label: "Fixture", kind: "standard" }],
      cells: {},
      projectCode: "SIN04",
      leed: null,
      language: "pt",
      referenceDefinitions: workspace.config.referenceDefinitions,
    });
    expect(summary.goals[0].text).toContain("Informação sintética");
    expect(summary.numericConstraints.requirements).toEqual([]);
  });
  it("preserves English when updating/resetting Portuguese and invalidates reviews without replacing evidence", async () => {
    const config = defaultMatrixConfig("SIN04");
    config.referenceDefinitions = {
      "bms:standards": { en: { ...content(), scope: "English fixture" } },
    };
    const cell = {
      ...emptyMatrixCell(),
      status: "verified",
      humanReviewed: true,
      requirement: "Existing fixture requirement",
      evidence: "Unchanged evidence reference",
      numericRequirements: [
        {
          id: "fixture",
          metric: "fixture",
          label: "Fixture",
          value: 20,
          operator: "min",
          unit: "%",
          scope: "fixture",
          basis: "fixture",
          reference: "FIXTURE",
          sourceUrl: "https://example.org/fixture",
          confirmed: true,
        },
      ],
    };
    data
      .get(projectStandardsMatrices)!
      .push({
        projectId: 4,
        revision: 0,
        configJson: JSON.stringify(config),
        cellsJson: JSON.stringify({ "bms:standards": cell }),
      });
    const api = caller();
    await api.saveReference(input());
    const saved = await api.workspace({ projectId: 4 });
    expect(saved.cells["bms:standards"]).toMatchObject({
      status: "under_review",
      humanReviewed: false,
      evidence: "Unchanged evidence reference",
      requirement: "Existing fixture requirement",
    });
    expect(saved.cells["bms:standards"].numericRequirements![0].confirmed).toBe(
      false
    );
    await api.saveReference({ ...input(), expectedRevision: 1, content: null });
    const reset = await api.workspace({ projectId: 4 });
    expect(
      reset.config.referenceDefinitions!["bms:standards"].pt
    ).toBeUndefined();
    expect(reset.config.referenceDefinitions!["bms:standards"].en!.scope).toBe(
      "English fixture"
    );
  });
  it("rejects cross-project, stale, unknown row and source URLs without losing the saved definition", async () => {
    await expect(
      caller("admin", [2]).saveReference(input())
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const api = caller();
    await api.saveReference(input());
    await expect(api.saveReference(input())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      api.saveReference({ ...input(), expectedRevision: 1, rowId: "foreign" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      api.saveReference({
        ...input(),
        expectedRevision: 1,
        content: {
          ...content(),
          sources: [{ title: "bad", url: "https://127.0.0.1/private" }],
        },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await api.workspace({ projectId: 4 })).revision).toBe(1);
  });
  it("scopes LEED definitions to current certification and version", async () => {
    data
      .get(leedCertifications)!
      .push({
        id: 50,
        projectId: 4,
        name: "Fixture",
        status: "active",
        leedSystem: "LEED v4 BD+C",
      });
    const api = caller();
    await api.saveReference({
      ...input(),
      columnId: "leed",
      certificationId: 50,
      certificationSystem: "LEED v4 BD+C",
    });
    expect(
      (await api.workspace({ projectId: 4 })).config.referenceDefinitions![
        `bms:${matrixLeedColumnKey(50, "LEED v4 BD+C")}`
      ]
    ).toBeDefined();
    data.get(leedCertifications)![0].leedSystem = "LEED v4.1 BD+C";
    await expect(
      api.saveReference({
        ...input(),
        expectedRevision: 1,
        columnId: "leed",
        certificationId: 50,
        certificationSystem: "LEED v4 BD+C",
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("rolls back definitions when the existing audit transaction fails", async () => {
    auditFailure = true;
    await expect(caller().saveReference(input())).rejects.toThrow(
      "fixture audit failure"
    );
    expect(data.get(projectStandardsMatrices)).toEqual([]);
  });
  it("persists hiding a technical catalogue row across reads and caller instances", async () => {
    const api = caller();
    const config = (await api.workspace({ projectId: 4 })).config;
    const technical = config.rows.find(row => row.id.startsWith("tech-"))!;
    expect(technical).toBeDefined();
    config.rows = config.rows.filter(row => row.id !== technical.id);
    await api.configure({ projectId: 4, expectedRevision: 0, config });
    const reread = await caller().workspace({ projectId: 4 });
    expect(reread.config.rows.some(row => row.id === technical.id)).toBe(false);
    expect(reread.config.hiddenRowIds).toContain(technical.id);
  });
  it("rejects duplicate check IDs and unsafe sources at the shared contract", () => {
    expect(
      projectReferenceContentSchema.safeParse({
        ...content(),
        checks: [content().checks[0], content().checks[0]],
      }).success
    ).toBe(false);
    expect(
      projectReferenceContentSchema.safeParse({
        ...content(),
        sources: [{ title: "bad", url: "http://example.org" }],
      }).success
    ).toBe(false);
  });
});
