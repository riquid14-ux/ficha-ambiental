import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./standards-analysis", () => ({
  analyseStandardsDocument: vi.fn(),
  analyseJointStandardsDocument: vi.fn(),
  extractStandardsPdf: vi.fn(),
  MAX_PDF_BYTES: 100,
}));
vi.mock("./standards-data", () => ({
  loadStandardsWorkspace: vi.fn(async () => ({
    assessments: [],
    evidence: [],
  })),
  persistStandardsAssessment: vi.fn(),
  persistStandardsEvidence: vi.fn(),
  persistStandardsJointAssessments: vi.fn(),
}));
vi.mock("./standards-plan-data", async () => {
  const { z } = await import("zod");
  return {
    loadStandardsPlans: vi.fn(async () => []),
    persistStandardsPlan: vi.fn(),
    standardPlanInputSchema: z.any(),
  };
});
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value, op: "eq" }),
  inArray: (column: any, value: any) => ({ column, value, op: "in" }),
}));
import { appSettings, auditLog, standardsScopes } from "../drizzle/schema";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import {
  CORPORATE_RECOMMENDATION_PREFIX,
  loadCorporateRecommendations,
  persistCorporateRecommendation,
  corporateRecommendationInputSchema,
} from "./standards-corporate-data";
import { createStandardsRouter } from "./standards-router";
let rows: any[] = [];
let scopes = [{ scopeKey: "corporate" }];
let writes: any[] = [];
let locks: string[] = [];
let brokenReadBack = false;
let auditFailed = false;
let audits: any[] = [];
function fakeDb() {
  const db: any = {
    select: () => ({
      from: (table: any) => {
        let condition: any;
        const query: any = {
          where: (value: any) => {
            condition = value;
            return query;
          },
          for: (value: string) => {
            locks.push(value);
            return query;
          },
          limit: () => query,
          then: (resolve: any, reject: any) =>
            Promise.resolve(
              table === standardsScopes
                ? scopes
                : brokenReadBack && writes.length
                  ? []
                  : rows
                      .filter(row =>
                        condition.op === "in"
                          ? condition.value.includes(row[condition.column.name])
                          : row[condition.column.name] === condition.value
                      )
                      .map(row => ({ ...row }))
            ).then(resolve, reject),
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) =>
        table === auditLog
          ? auditFailed
            ? Promise.reject(new Error("Synthetic audit failure"))
            : Promise.resolve(audits.push(value))
          : {
              onDuplicateKeyUpdate: async ({ set }: any) => {
                if (table === auditLog)
                  throw new Error("Unexpected upsert for audit");
                expect(table).toBe(appSettings);
                writes.push({ table, value });
                const existing = rows.find(row => row.key === value.key);
                if (existing) Object.assign(existing, set);
                else rows.push({ id: rows.length + 1, ...value });
              },
            },
    }),
    transaction: async (callback: any) => {
      const snapshot = structuredClone(rows);
      try {
        return await callback(db);
      } catch (error) {
        rows = snapshot;
        throw error;
      }
    },
  };
  return db;
}
const first = STANDARD_CATALOG[0].id,
  second = STANDARD_CATALOG[1].id;
const key = (id: string) => `${CORPORATE_RECOMMENDATION_PREFIX}${id}`;
function caller(role: string) {
  return createStandardsRouter().createCaller({
    user: { id: 1, role },
    req: {},
    res: {},
  } as TrpcContext);
}
beforeEach(() => {
  vi.clearAllMocks();
  rows = [];
  writes = [];
  locks = [];
  scopes = [{ scopeKey: "corporate" }];
  brokenReadBack = false;
  audits = [];
  auditFailed = false;
  mocks.getDb.mockResolvedValue(fakeDb());
});
describe("corporate standards recommendation persistence", () => {
  it("persists true then false and survives a fresh read without writing any plan or assessment", async () => {
    await expect(
      persistCorporateRecommendation(
        { id: 1, role: "admin", name: "Synthetic Admin" },
        { standardId: first, recommended: true }
      )
    ).resolves.toEqual({ standardId: first, recommended: true });
    expect(await loadCorporateRecommendations()).toEqual([
      { standardId: first, recommended: true },
    ]);
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: first, recommended: false }
    );
    expect(await loadCorporateRecommendations()).toEqual([
      { standardId: first, recommended: false },
    ]);
    expect(rows).toHaveLength(1);
    expect(writes.every(write => write.table === appSettings)).toBe(true);
    expect(locks).toEqual(["update", "update"]);
  });
  it("keeps different standards independent and leaves other settings unchanged", async () => {
    rows = [{ key: "brand_logo", value: "unchanged" }];
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: first, recommended: true }
    );
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: second, recommended: true }
    );
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: first, recommended: false }
    );
    expect(await loadCorporateRecommendations()).toEqual([
      { standardId: first, recommended: false },
      { standardId: second, recommended: true },
    ]);
    expect(rows[0]).toEqual({ key: "brand_logo", value: "unchanged" });
  });
  it("reads only canonical keys and safely excludes malformed metadata without writes", async () => {
    rows = [
      { key: key(first), value: "{broken" },
      { key: key(second), value: '{"recommended":"yes"}' },
      { key: key("unknown-iso"), value: '{"recommended":true}' },
      { key: "brand_logo", value: "secret" },
    ];
    expect(await loadCorporateRecommendations()).toEqual([]);
    expect(writes).toEqual([]);
  });
  it.each(["dono_obra", "pm", "raa", "user"])(
    "rejects %s using the existing admin contract",
    async role => {
      await expect(
        persistCorporateRecommendation(
          { id: 1, role },
          { standardId: first, recommended: true }
        )
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it.each([
    { standardId: "not-a-standard", recommended: true },
    { standardId: first, recommended: "yes" },
    { standardId: first, recommended: true, projectId: 2 },
    { standardId: first, recommended: true, scopeKey: "project-2" },
  ])("rejects invalid or overridden input %j", async supplied => {
    expect(corporateRecommendationInputSchema.safeParse(supplied).success).toBe(
      false
    );
    await expect(
      persistCorporateRecommendation(
        { id: 1, role: "admin", name: "Synthetic Admin" },
        supplied as any
      )
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("fails honestly without database or corporate scope", async () => {
    mocks.getDb.mockResolvedValueOnce(null);
    await expect(loadCorporateRecommendations()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    scopes = [];
    await expect(
      persistCorporateRecommendation(
        { id: 1, role: "admin", name: "Synthetic Admin" },
        { standardId: first, recommended: true }
      )
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(writes).toEqual([]);
  });
  it("audits before and after inside the transaction and rolls back on audit failure", async () => {
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: first, recommended: true }
    );
    await persistCorporateRecommendation(
      { id: 1, role: "admin", name: "Synthetic Admin" },
      { standardId: first, recommended: false }
    );
    expect(audits[0]).toMatchObject({
      userId: 1,
      userName: "Synthetic Admin",
      oldValue: null,
      action: "standards_recommendation_saved",
    });
    expect(JSON.parse(audits[1].oldValue)).toEqual({
      scopeKey: "corporate",
      standardId: first,
      recommended: true,
    });
    expect(JSON.parse(audits[1].newValue)).toEqual({
      scopeKey: "corporate",
      standardId: first,
      recommended: false,
    });
    const previous = structuredClone(rows);
    auditFailed = true;
    await expect(
      persistCorporateRecommendation(
        { id: 1, role: "admin" },
        { standardId: first, recommended: true }
      )
    ).rejects.toThrow("Synthetic audit failure");
    expect(rows).toEqual(previous);
  });
  it("rolls back an unconfirmed write instead of reporting success", async () => {
    brokenReadBack = true;
    await expect(
      persistCorporateRecommendation(
        { id: 1, role: "admin", name: "Synthetic Admin" },
        { standardId: first, recommended: true }
      )
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(rows).toEqual([]);
  });
});
describe("corporate recommendation router", () => {
  it("integrates into the existing standards router and workspace", async () => {
    expect(
      await caller("admin").saveRecommendation({
        standardId: first,
        recommended: true,
      })
    ).toEqual({
      success: true,
      recommendation: { standardId: first, recommended: true },
    });
    expect((await caller("admin").workspace({})).recommendations).toEqual([
      { standardId: first, recommended: true },
    ]);
  });
  it.each(["dono_obra", "pm", "raa"])(
    "rejects recommendation writes for %s",
    async role => {
      await expect(
        caller(role).saveRecommendation({
          standardId: first,
          recommended: true,
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it.each(["pm", "raa"])(
    "does not load recommendations for %s in corporate workspace",
    async role => {
      expect((await caller(role).workspace({})).recommendations).toEqual([]);
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
});
