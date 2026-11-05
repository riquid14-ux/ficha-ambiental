import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  storageGet: vi.fn(),
  storageGetSignedUrl: vi.fn(),
  getLeedMaterialDocuments: vi.fn(),
}));
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  getLeedMaterialDocuments: mocks.getLeedMaterialDocuments,
}));
vi.mock("./storage", () => ({
  storageGet: mocks.storageGet,
  storageGetSignedUrl: mocks.storageGetSignedUrl,
}));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
  inArray: (column: any, values: any[]) => ({ column, values }),
  and: (...conditions: any[]) => ({ conditions }),
  desc: (column: any) => ({ column, descending: true }),
}));
import {
  leedCertifications,
  leedCredits,
  leedMaterialDocuments,
  leedMaterials,
  projects,
  projectStandardsMatrices,
  standardsEvidence,
} from "../drizzle/schema";
import { createProjectStandardsRouter } from "./project-standards-router";
import { defaultMatrixConfig } from "../shared/project-standards-matrix";

const rows = new Map<any, any[]>();
const operations: { table: any; fields: any; condition: any; limit: number }[] =
  [];
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.conditions)
    return condition.conditions.every((item: any) => matches(row, item));
  if (condition.values)
    return condition.values.includes(row[condition.column.name]);
  return row[condition.column.name] === condition.value;
}
function fakeDb() {
  return {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any;
        let limit = Infinity;
        let order: any[] = [];
        const query: any = {
          where: (value: any) => {
            condition = value;
            return query;
          },
          orderBy: (...value: any[]) => {
            order = value;
            return query;
          },
          limit: (value: number) => {
            limit = value;
            return query;
          },
          then: (resolve: any, reject: any) => {
            operations.push({ table, fields, condition, limit });
            const data = (rows.get(table) || [])
              .filter(row => matches(row, condition))
              .sort((a, b) => {
                for (const item of order) {
                  const column = item.column || item;
                  const comparison =
                    a[column.name] < b[column.name]
                      ? -1
                      : a[column.name] > b[column.name]
                        ? 1
                        : 0;
                  if (comparison)
                    return item.descending ? -comparison : comparison;
                }
                return 0;
              })
              .slice(0, limit)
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
  };
}
function caller(role = "admin", allowed = [1], moduleAllowed = true) {
  const access = vi.fn(async (_user, projectId: number) => {
    if (!allowed.includes(projectId) || !moduleAllowed)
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
const input = { projectId: 1, rowId: "interior-lighting" };
function material(
  id: number,
  elementName: string,
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    certificationId: 11,
    buildingArea: "eletrico",
    elementName,
    productName: `Real product ${id}`,
    manufacturer: "Actual manufacturer",
    recordStatus: "proposed",
    technicalStatus: "evidence_pending",
    requirementsSnapshot: null,
    creditIdsJson: "[]",
    metadataJson: '{"private":"metadata"}',
    assessorConclusion: "Not for this response",
    ...extra,
  };
}
function document(
  id: number,
  materialId: number,
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    materialId,
    filename: `document-${id}.pdf`,
    documentType: "datasheet",
    fileKey: `leed/materials/1/${materialId}/document-${id}.pdf`,
    uploadedAt: id,
    analysisStatus: "completed",
    analysisJson: '{"private":"analysis"}',
    ...extra,
  };
}
function saveConfig(config = defaultMatrixConfig()) {
  rows.set(projectStandardsMatrices, [
    {
      projectId: 1,
      configJson: JSON.stringify(config),
      cellsJson: "{}",
      revision: 7,
    },
  ]);
}
function tableQueries(table: any) {
  return operations.filter(op => op.table === table);
}

beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  operations.length = 0;
  rows.set(projects, [
    { id: 1, code: "SIN02" },
    { id: 2, code: "SIN03" },
  ]);
  rows.set(projectStandardsMatrices, []);
  rows.set(leedCertifications, [
    {
      id: 11,
      projectId: 1,
      name: "Project scope",
      leedSystem: "LEED v4.1 BD+C",
      status: "active",
    },
  ]);
  rows.set(leedMaterials, [material(21, "Iluminação interior")]);
  rows.set(leedMaterialDocuments, [document(31, 21)]);
  rows.set(leedCredits, []);
  rows.set(standardsEvidence, [
    { id: 90, sourceUrl: "https://corporate.example/iso.pdf" },
  ]);
  mocks.getDb.mockResolvedValue(fakeDb());
  mocks.storageGet.mockImplementation(async (key: string) => ({
    key,
    url: `/api/storage/object/${key}`,
  }));
});

describe("project Standards element documents", () => {
  it("rejects cross-project access before any router database or storage queries", async () => {
    const c = caller("pm");
    await expect(
      c.api.elementDocuments({ ...input, projectId: 2 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(c.access).toHaveBeenCalledWith(
      expect.objectContaining({ role: "pm" }),
      2
    );
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(operations).toEqual([]);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });
  it("uses the injected project/module grant and denies a PM without documentacao before queries", async () => {
    const c = caller("pm", [1], false);
    await expect(c.api.elementDocuments(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(c.access).toHaveBeenCalledTimes(1);
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(operations).toEqual([]);
  });
  it.each(["ee", "ee_partner", "rap", "observador", "user"])(
    "blocks %s before project lookup",
    async role => {
      const c = caller(role);
      await expect(c.api.elementDocuments(input)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(c.access).not.toHaveBeenCalled();
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it("RAA receives an explicit document denial without consulting LEED materials, documents or credits", async () => {
    const result = await caller("raa").api.elementDocuments(input);
    expect(result).toEqual({
      canReadDocuments: false,
      certification: null,
      truncated: false,
      materials: [],
      documents: [],
      credits: [],
    });
    expect(operations.map(op => op.table)).toEqual([
      projects,
      projectStandardsMatrices,
    ]);
    expect(mocks.getLeedMaterialDocuments).not.toHaveBeenCalled();
    expect(mocks.storageGet).not.toHaveBeenCalled();
    expect(mocks.storageGetSignedUrl).not.toHaveBeenCalled();
  });
  it.each(["admin", "dono_obra", "pm"])(
    "allows %s the real identity and private document metadata only",
    async role => {
      const result = await caller(role).api.elementDocuments(input);
      expect(result.canReadDocuments).toBe(true);
      expect(result.materials).toEqual([
        {
          id: 21,
          elementName: "Iluminação interior",
          productName: "Real product 21",
          manufacturer: "Actual manufacturer",
          recordStatus: "proposed",
          technicalStatus: "evidence_pending",
          requirementsSnapshot: null,
          creditIds: [],
        },
      ]);
      expect(result.documents).toEqual([
        {
          id: 31,
          materialId: 21,
          filename: "document-31.pdf",
          documentType: "datasheet",
          url: "/api/storage/object/leed/materials/1/21/document-31.pdf",
        },
      ]);
      expect(result.certification?.id).toBe(11);
      expect(result.truncated).toBe(false);
      expect(JSON.stringify(result)).not.toMatch(
        /fileKey|analysisJson|metadataJson|assessorConclusion/
      );
      expect(mocks.storageGet).toHaveBeenCalledTimes(1);
      expect(mocks.storageGetSignedUrl).not.toHaveBeenCalled();
      expect(tableQueries(standardsEvidence)).toEqual([]);
    }
  );
  it("LED matches its exact pt/en template names and label, never BMS, power equipment or product-name heuristics", async () => {
    rows.set(leedMaterials, [
      material(21, "Iluminação interior"),
      material(22, "Interior lighting"),
      material(23, "  léd  "),
      material(24, "BMS e automação de edifício"),
      material(25, "UPS e baterias"),
      material(26, "Switchgear", { productName: "LED" }),
      material(27, "LED controllers"),
      material(28, "LED", { buildingArea: "exterior" }),
    ]);
    rows.set(
      leedMaterialDocuments,
      [21, 22, 23, 24, 25, 26, 27, 28].map(id => document(id + 100, id))
    );
    const result = await caller().api.elementDocuments(input);
    expect(result.materials.map(item => item.id)).toEqual([21, 22, 23]);
    expect(result.documents.map(item => item.materialId)).toEqual([23, 22, 21]);
    expect(tableQueries(leedMaterialDocuments)).toHaveLength(1);
    expect(tableQueries(leedMaterialDocuments)[0].condition.values).toEqual([
      21, 22, 23,
    ]);
    expect(mocks.getLeedMaterialDocuments).not.toHaveBeenCalled();
  });
  it("BMS matches its label and exact pt/en templates, not the entire electric area", async () => {
    rows.set(leedMaterials, [
      material(21, "BMS"),
      material(22, "BMS and building automation"),
      material(23, "BMS e automação de edifício"),
      material(24, "Iluminação interior"),
      material(25, "Supervisão e controladores"),
    ]);
    expect(
      (
        await caller().api.elementDocuments({ ...input, rowId: "bms" })
      ).materials.map(item => item.id)
    ).toEqual([21, 22, 23]);
  });
  it("concrete matches its exact pt/en template without exposing steel in the same area", async () => {
    rows.set(leedMaterials, [
      material(21, "Betão estrutural por classe", {
        buildingArea: "estrutura",
      }),
      material(22, "Structural concrete by grade", {
        buildingArea: "estrutura",
      }),
      material(23, "Aço de armadura", { buildingArea: "estrutura" }),
      material(24, "Steel structure", {
        buildingArea: "estrutura",
        materialFamily: "Betão pronto",
      }),
    ]);
    expect(
      (
        await caller().api.elementDocuments({ ...input, rowId: "concrete" })
      ).materials.map(item => item.id)
    ).toEqual([21, 22]);
  });
  it("uses the currently configured row label/template, not a stale default or caller-supplied template", async () => {
    const config = defaultMatrixConfig();
    config.rows = [
      { id: "bespoke", area: "eletrico", label: "Chosen fitting" },
    ];
    saveConfig(config);
    rows.set(leedMaterials, [
      material(21, "Chosen fitting"),
      material(22, "LED"),
    ]);
    expect(
      (
        await caller().api.elementDocuments({ ...input, rowId: "bespoke" })
      ).materials.map(item => item.id)
    ).toEqual([21]);
    await expect(caller().api.elementDocuments(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      caller().api.elementDocuments({
        ...input,
        rowId: "bespoke",
        templateId: "bms",
      } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("never queries LEED when the current matrix has disabled it", async () => {
    const config = defaultMatrixConfig();
    config.includeLeed = false;
    saveConfig(config);
    expect((await caller().api.elementDocuments(input)).documents).toEqual([]);
    expect(operations.map(op => op.table)).toEqual([
      projects,
      projectStandardsMatrices,
    ]);
  });
  it("selects only the project's active certification, excluding archived, other-project and older eligible materials", async () => {
    rows.set(leedCertifications, [
      { id: 10, projectId: 1, status: "archived" },
      { id: 11, projectId: 1, status: "active", leedSystem: "v4.1" },
      { id: 12, projectId: 2, status: "active" },
      { id: 13, projectId: 1, status: "planning" },
    ]);
    rows.set(leedMaterials, [
      material(21, "LED"),
      material(22, "LED", { certificationId: 10 }),
      material(23, "LED", { certificationId: 12 }),
      material(24, "LED", { certificationId: 13 }),
    ]);
    rows.set(
      leedMaterialDocuments,
      [21, 22, 23, 24].map(id => document(id + 100, id))
    );
    const result = await caller().api.elementDocuments(input);
    expect(result.certification?.id).toBe(11);
    expect(result.documents.map(item => item.materialId)).toEqual([21]);
  });
  it("uses certification()'s most recent eligible fallback, never archived fallback", async () => {
    rows.set(leedCertifications, [
      { id: 9, projectId: 1, status: "planning" },
      { id: 11, projectId: 1, status: "submitted" },
      { id: 12, projectId: 1, status: "archived" },
    ]);
    expect((await caller().api.elementDocuments(input)).certification?.id).toBe(
      11
    );
  });
  it.each(["archived", "other-project", "none"])(
    "returns no materials or documents when only %s certifications exist",
    async scenario => {
      rows.set(
        leedCertifications,
        scenario === "none"
          ? []
          : [
              {
                id: 11,
                projectId: scenario === "other-project" ? 2 : 1,
                status: scenario === "archived" ? "archived" : "active",
              },
            ]
      );
      const result = await caller().api.elementDocuments(input);
      expect(result.certification).toBeNull();
      expect(result.materials).toEqual([]);
      expect(result.documents).toEqual([]);
      expect(tableQueries(leedMaterials)).toEqual([]);
      expect(tableQueries(leedMaterialDocuments)).toEqual([]);
      expect(mocks.storageGet).not.toHaveBeenCalled();
    }
  );
  it("truthfully returns a real material without documents and invents neither evidence nor conformity", async () => {
    rows.set(leedMaterialDocuments, []);
    const result = await caller().api.elementDocuments(input);
    expect(result.materials).toHaveLength(1);
    expect(result.materials[0].technicalStatus).toBe("evidence_pending");
    expect(result.documents).toEqual([]);
    expect(result.credits).toEqual([]);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });
  it("does not invent material records from templates or scan documents when no material matches", async () => {
    rows.set(leedMaterials, [material(21, "BMS")]);
    const result = await caller().api.elementDocuments(input);
    expect(result.materials).toEqual([]);
    expect(result.documents).toEqual([]);
    expect(tableQueries(leedMaterialDocuments)).toEqual([]);
    expect(tableQueries(leedCredits)).toEqual([]);
  });
  it("rejects missing projects, unknown rows and corrupt saved configuration before LEED reads", async () => {
    rows.set(projects, []);
    await expect(caller().api.elementDocuments(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    rows.set(projects, [{ id: 1, code: "SIN02" }]);
    await expect(
      caller().api.elementDocuments({ ...input, rowId: "missing" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    rows.set(projectStandardsMatrices, [
      { projectId: 1, configJson: "invalid", cellsJson: "{}" },
    ]);
    await expect(caller().api.elementDocuments(input)).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    expect(tableQueries(leedCertifications)).toEqual([]);
    expect(tableQueries(leedMaterialDocuments)).toEqual([]);
  });
  it("omits malformed and non-LEED storage keys instead of returning public or unrelated URLs", async () => {
    rows.set(leedMaterialDocuments, [
      document(31, 21),
      document(32, 21, { fileKey: "standards-training/private.pdf" }),
      document(33, 21, { fileKey: "leed/../other.pdf" }),
    ]);
    const result = await caller().api.elementDocuments(input);
    expect(result.documents.map(item => item.id)).toEqual([31]);
    expect(mocks.storageGet).toHaveBeenCalledTimes(1);
  });
  it("returns only explicitly linked credits from the same certification with bounded stored requirements, not points or approval status", async () => {
    rows.set(leedMaterials, [
      material(21, "LED", {
        requirementsSnapshot: "r".repeat(6000),
        creditIdsJson: '[41,42,41,43,"44",-1,null]',
      }),
    ]);
    rows.set(leedCredits, [
      {
        id: 41,
        certificationId: 11,
        title: "Stored project strategy",
        category: "EA",
        requirements: "c".repeat(6000),
        selectedForTarget: true,
        availablePoints: 6,
        technicalStatus: "conform",
      },
      {
        id: 42,
        certificationId: 12,
        title: "Other project",
        category: "EA",
        selectedForTarget: true,
      },
      {
        id: 43,
        certificationId: 11,
        title: "Linked MR",
        category: "MR",
        requirements: null,
        selectedForTarget: false,
      },
      {
        id: 44,
        certificationId: 11,
        title: "Unlinked same area",
        category: "EA",
        selectedForTarget: true,
      },
    ]);
    const result = await caller().api.elementDocuments(input);
    expect(result.materials[0].requirementsSnapshot).toHaveLength(5000);
    expect(result.materials[0].creditIds).toEqual([41, 43]);
    expect(result.credits).toEqual([
      {
        id: 41,
        name: "Stored project strategy",
        category: "EA",
        requirements: "c".repeat(5000),
        selectedForTarget: true,
      },
      {
        id: 43,
        name: "Linked MR",
        category: "MR",
        requirements: null,
        selectedForTarget: false,
      },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/availablePoints|creditIdsJson/);
    expect(tableQueries(leedCredits)).toHaveLength(1);
  });
  it.each(["invalid", "{}", '["41",null,-1,1.5,2147483648]'])(
    "handles invalid creditIdsJson %s without querying credits",
    async creditIdsJson => {
      rows.set(leedMaterials, [material(21, "LED", { creditIdsJson })]);
      expect((await caller().api.elementDocuments(input)).credits).toEqual([]);
      expect(tableQueries(leedCredits)).toEqual([]);
    }
  );
  it("caps scans at 100 materials, batches up to 200 newest documents and signals bounded coverage without N+1", async () => {
    rows.set(
      leedMaterials,
      Array.from({ length: 105 }, (_, index) => material(index + 1, "LED"))
    );
    rows.set(
      leedMaterialDocuments,
      Array.from({ length: 250 }, (_, index) =>
        document(index + 1, (index % 100) + 1)
      )
    );
    const result = await caller().api.elementDocuments(input);
    expect(result.materials).toHaveLength(100);
    expect(result.documents).toHaveLength(200);
    expect(result.documents[0].id).toBe(250);
    expect(result.truncated).toBe(true);
    expect(tableQueries(leedMaterials)).toHaveLength(1);
    expect(tableQueries(leedMaterials)[0].limit).toBe(100);
    expect(tableQueries(leedMaterialDocuments)).toHaveLength(1);
    expect(tableQueries(leedMaterialDocuments)[0].limit).toBe(200);
    expect(operations).toHaveLength(5);
    expect(mocks.getLeedMaterialDocuments).not.toHaveBeenCalled();
  });
  it("caps explicitly linked credits at 50 in one query and filters returned material links to that scope", async () => {
    const creditIds = Array.from({ length: 60 }, (_, index) => index + 1);
    rows.set(leedMaterials, [
      material(21, "LED", { creditIdsJson: JSON.stringify(creditIds) }),
    ]);
    rows.set(
      leedCredits,
      creditIds.map(id => ({
        id,
        certificationId: 11,
        title: `Credit ${id}`,
        category: "EA",
        requirements: null,
        selectedForTarget: false,
      }))
    );
    const result = await caller().api.elementDocuments(input);
    expect(result.credits).toHaveLength(50);
    expect(result.materials[0].creditIds).toHaveLength(50);
    expect(result.truncated).toBe(true);
    expect(tableQueries(leedCredits)).toHaveLength(1);
    expect(tableQueries(leedCredits)[0].limit).toBe(50);
  });
});
