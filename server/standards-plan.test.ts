import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import type { StandardPlanInput } from "../shared/standards-types";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  audit: vi.fn(),
  workspace: vi.fn(),
  assessment: vi.fn(),
  evidence: vi.fn(),
}));
vi.mock("./db", () => ({ getDb: mocks.getDb, insertAuditLog: mocks.audit }));
vi.mock("./standards-data", () => ({
  loadStandardsWorkspace: mocks.workspace,
  persistStandardsAssessment: mocks.assessment,
  persistStandardsEvidence: mocks.evidence,
}));
vi.mock("./standards-analysis", () => ({
  analyseStandardsDocument: vi.fn(),
  extractStandardsPdf: vi.fn(),
  MAX_PDF_BYTES: 1024,
}));
vi.mock("drizzle-orm", async importOriginal => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (column: any, value: any) => ({ column, value, op: "eq" }),
    and: (...conditions: any[]) => ({ conditions, op: "and" }),
  };
});
import {
  standardsAssessments,
  standardsEvidence,
  standardsPlans,
  standardsScopes,
  standardsRegister,
  leedTasks,
} from "../drizzle/schema";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { createStandardsRouter } from "./standards-router";
import {
  loadStandardsPlans,
  persistStandardsPlan,
  standardPlanInputSchema,
} from "./standards-plan-data";

const standard = STANDARD_CATALOG[0];
const NOW = Date.UTC(2026, 10, 3, 17, 30);
const TODAY = Date.UTC(2026, 10, 3);
const LAST_DATE = Date.UTC(2100, 11, 31);
const actor = { id: 7, role: "admin", fullName: "Administrator" };
const rows = new Map<any, any[]>();
type Operation = {
  kind: string;
  table: any;
  condition?: any;
  lock?: string;
  limit?: number;
  value?: any;
};
const operations: Operation[] = [];
let nextId = 100;
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.op === "and")
    return condition.conditions.every((item: any) => matches(row, item));
  return row[condition.column.name] === condition.value;
}
function fakeDatabase(ignoreFilters = false) {
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any;
        let limit: number | undefined;
        let lock: string | undefined;
        const query: any = {
          where: (value: any) => {
            condition = value;
            return query;
          },
          limit: (value: number) => {
            limit = value;
            return query;
          },
          for: (value: string) => {
            lock = value;
            return query;
          },
          then: (resolve: any, reject: any) => {
            operations.push({ kind: "select", table, condition, limit, lock });
            let result = (rows.get(table) || []).filter(
              row => ignoreFilters || matches(row, condition)
            );
            if (limit !== undefined) result = result.slice(0, limit);
            result = result.map(row =>
              fields
                ? Object.fromEntries(
                    Object.entries(fields).map(([key, column]: any) => [
                      key,
                      row[column.name],
                    ])
                  )
                : { ...row }
            );
            return Promise.resolve(result).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) => ({
        onDuplicateKeyUpdate: async ({ set }: any) => {
          operations.push({ kind: "insert", table, value });
          const existing = (rows.get(table) || []).find(
            row =>
              row.scopeKey === value.scopeKey &&
              row.standardId === value.standardId
          );
          if (existing) Object.assign(existing, set);
          else rows.get(table)!.push({ id: nextId++, ...value });
        },
      }),
    }),
    transaction: async (fn: any) => {
      const snapshot = new Map(
        Array.from(rows, ([table, values]) => [table, structuredClone(values)])
      );
      try {
        return await fn(db);
      } catch (error) {
        snapshot.forEach((values, table) => rows.set(table, values));
        throw error;
      }
    },
  };
  return db;
}
function input(overrides: Partial<StandardPlanInput> = {}): StandardPlanInput {
  return {
    projectId: null,
    standardId: standard.id,
    mode: "unscheduled",
    targetYear: null,
    targetAt: null,
    responsible: null,
    notes: null,
    ...overrides,
  };
}
function plan(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    scopeKey: "corporate",
    standardId: standard.id,
    mode: "year",
    targetYear: 2027,
    targetAt: null,
    responsible: "Corporate team",
    notes: "Internal preparation only",
    startedAt: null,
    updatedBy: actor.id,
    updatedAt: new Date(NOW),
    ...overrides,
  };
}
function context(role = "admin"): TrpcContext {
  return {
    user: {
      id: actor.id,
      role,
      fullName: actor.fullName,
      openId: "plan-test",
      totpEnabled: 1,
      mustChangePassword: 0,
      createdAt: new Date(NOW),
    },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext;
}
function caller(role = "admin") {
  return createStandardsRouter().createCaller(context(role));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  nextId = 100;
  operations.length = 0;
  rows.clear();
  rows.set(standardsScopes, [
    { scopeKey: "corporate", title: "Corporate ISO" },
  ]);
  rows.set(standardsPlans, []);
  // Deliberately include existing formal reviews and independent module state.
  rows.set(standardsAssessments, [
    { id: 40, status: "verified", reviewedBy: 3 },
  ]);
  rows.set(standardsEvidence, [{ id: 41, title: "Controlled evidence" }]);
  rows.set(standardsRegister, [{ id: 42, status: "confirmed" }]);
  rows.set(leedTasks, [{ id: 43, status: "done" }]);
  mocks.getDb.mockResolvedValue(fakeDatabase());
  mocks.audit.mockResolvedValue(undefined);
  mocks.workspace.mockResolvedValue({
    assessments: [],
    evidence: [],
    projects: [],
  });
  mocks.assessment.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe("corporate ISO plan authorization", () => {
  it.each([
    "dono_obra",
    "pm",
    "raa",
    "user",
    "ee",
    "ee_partner",
    "rap",
    "observador",
  ])("forbids %s from setting goals before database access", async role => {
    await expect(caller(role).savePlan(input())).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("rejects anonymous reads and writes", async () => {
    const api = createStandardsRouter().createCaller({
      ...context(),
      user: null,
    });
    await expect(api.savePlan(input())).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(api.workspace({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("also rejects a non-administrator calling the helper directly", async () => {
    await expect(
      persistStandardsPlan({ ...actor, role: "dono_obra" }, input())
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each(["admin", "dono_obra"])(
    "%s reads corporate goals; only admin can plan",
    async role => {
      rows.set(standardsPlans, [plan()]);
      const result = await caller(role).workspace({});
      expect(result).toMatchObject({
        scope: "corporate",
        projects: [],
        canRead: true,
        canWrite: true,
        canPlan: role === "admin",
        plans: [plan()],
      });
      expect(mocks.workspace).toHaveBeenCalledTimes(1);
      expect(mocks.audit).not.toHaveBeenCalled();
      expect(operations.every(op => op.kind === "select")).toBe(true);
    }
  );
  it.each(["pm", "raa"])(
    "%s receives no confidential goals or preparation metadata",
    async role => {
      rows.set(standardsPlans, [plan({ notes: "Confidential" })]);
      const result = await caller(role).workspace({});
      expect(result).toMatchObject({
        canPlan: false,
        canRead: false,
        canWrite: false,
        plans: [],
        assessments: [],
        evidence: [],
        projects: [],
      });
      expect(result.catalog).toEqual(STANDARD_CATALOG);
      expect(mocks.getDb).not.toHaveBeenCalled();
      expect(mocks.workspace).not.toHaveBeenCalled();
    }
  );
  it("preserves DO's existing assessment-writing permission", async () => {
    const assessment = {
      projectId: null,
      standardId: standard.id,
      requirementId: standard.requirements[0].id,
      status: "in_progress" as const,
      checkedEvidence: [],
      evidenceIds: [],
      notes: null,
      gap: null,
      responsible: null,
      dueAt: null,
      justification: null,
    };
    await expect(
      caller("dono_obra").saveAssessment(assessment)
    ).resolves.toEqual({ success: true });
    expect(mocks.assessment).toHaveBeenCalledWith(
      expect.objectContaining({ role: "dono_obra" }),
      standard.requirements[0],
      assessment
    );
    expect(rows.get(standardsPlans)).toEqual([]);
  });
  it("rejects a project-specific workspace before either loader runs", async () => {
    await expect(caller().workspace({ projectId: 1 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.workspace).not.toHaveBeenCalled();
  });
});

describe("strict goal validation and UTC boundaries", () => {
  const invalidCases: [string, Record<string, unknown>][] = [
    ["project override", { projectId: 1 }],
    ["scope override", { scopeKey: "corporate" }],
    ["unknown standard", { standardId: "unknown-iso" }],
    ["unknown mode", { mode: "certified" }],
    ["server-owned start", { startedAt: NOW }],
    ["server-owned actor", { updatedBy: 99 }],
    ["oversize notes", { notes: "a".repeat(2001) }],
    ["oversize responsible", { responsible: "a".repeat(256) }],
    ["now plus year", { mode: "now", targetYear: 2027 }],
    ["now plus date", { mode: "now", targetAt: TODAY }],
    ["unscheduled plus year", { targetYear: 2027 }],
    ["unscheduled plus date", { targetAt: TODAY }],
    ["year without target", { mode: "year" }],
    ["past UTC year", { mode: "year", targetYear: 2025 }],
    ["fractional year", { mode: "year", targetYear: 2027.5 }],
    ["year beyond 2100", { mode: "year", targetYear: 2101 }],
    [
      "year and exact date",
      { mode: "year", targetYear: 2027, targetAt: TODAY },
    ],
    ["date without target", { mode: "date" }],
    [
      "date plus separate year",
      { mode: "date", targetAt: TODAY, targetYear: 2026 },
    ],
    ["yesterday", { mode: "date", targetAt: Date.UTC(2026, 10, 2) }],
    [
      "local-looking midnight",
      { mode: "date", targetAt: Date.UTC(2026, 10, 4, 1) },
    ],
    ["nonzero minute", { mode: "date", targetAt: Date.UTC(2026, 10, 4, 0, 1) }],
    ["nonzero second", { mode: "date", targetAt: TODAY + 1000 }],
    ["nonzero millisecond", { mode: "date", targetAt: TODAY + 1 }],
    ["fractional epoch", { mode: "date", targetAt: TODAY + 0.5 }],
    ["date beyond 2100", { mode: "date", targetAt: Date.UTC(2101, 0, 1) }],
    ["invalid date NaN", { mode: "date", targetAt: NaN }],
    ["invalid date infinity", { mode: "date", targetAt: Infinity }],
    ["string timestamp", { mode: "date", targetAt: "2027-01-01" }],
  ];
  it.each(invalidCases)(
    "rejects %s before reads or writes",
    async (_label, overrides) => {
      await expect(
        caller().savePlan({ ...input(), ...overrides } as any)
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(mocks.getDb).not.toHaveBeenCalled();
      expect(mocks.audit).not.toHaveBeenCalled();
    }
  );
  it.each(["projectId", "targetYear", "targetAt", "responsible", "notes"])(
    "requires explicit %s",
    async key => {
      const value: any = input();
      delete value[key];
      await expect(caller().savePlan(value)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it("uses the current UTC year at parse time, including New Year", () => {
    vi.setSystemTime(Date.UTC(2026, 11, 31, 23, 59));
    expect(
      standardPlanInputSchema.safeParse(
        input({ mode: "year", targetYear: 2026 })
      ).success
    ).toBe(true);
    vi.setSystemTime(Date.UTC(2027, 0, 1));
    expect(
      standardPlanInputSchema.safeParse(
        input({ mode: "year", targetYear: 2026 })
      ).success
    ).toBe(false);
    expect(
      standardPlanInputSchema.safeParse(
        input({ mode: "year", targetYear: 2027 })
      ).success
    ).toBe(true);
  });
  it("revalidates invalid direct helper input without trusting a caller", async () => {
    await expect(
      persistStandardsPlan(actor, { ...input(), scopeKey: "project-1" } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("corporate goal persistence only", () => {
  it.each([
    ["now", input({ mode: "now" }), NOW],
    ["current year", input({ mode: "year", targetYear: 2026 }), null],
    ["2027", input({ mode: "year", targetYear: 2027 }), null],
    ["2100", input({ mode: "year", targetYear: 2100 }), null],
    ["today", input({ mode: "date", targetAt: TODAY }), null],
    [
      "exact future date",
      input({ mode: "date", targetAt: Date.UTC(2027, 5, 12) }),
      null,
    ],
    ["last day 2100", input({ mode: "date", targetAt: LAST_DATE }), null],
    ["unscheduled", input(), null],
  ] as const)(
    "saves %s under the corporate parent lock without assessment changes",
    async (_label, value, startedAt) => {
      const before = [...rows]
        .filter(([table]) => table !== standardsPlans)
        .map(([table, values]) => [table, structuredClone(values)] as const);
      const result = await caller().savePlan(value);
      expect(result).toMatchObject({
        success: true,
        plan: {
          id: 100,
          scopeKey: "corporate",
          standardId: standard.id,
          mode: value.mode,
          targetYear: value.targetYear,
          targetAt: value.targetAt,
          startedAt,
          updatedBy: actor.id,
          updatedAt: new Date(NOW),
        },
      });
      expect(rows.get(standardsPlans)).toHaveLength(1);
      expect(rows.get(standardsPlans)![0]).not.toHaveProperty("projectId");
      expect(operations[0]).toMatchObject({
        kind: "select",
        table: standardsScopes,
        lock: "update",
        condition: { column: standardsScopes.scopeKey, value: "corporate" },
      });
      expect(
        operations.every(
          op => op.table === standardsScopes || op.table === standardsPlans
        )
      ).toBe(true);
      expect(
        operations.filter(op => op.kind !== "select").map(op => op.table)
      ).toEqual([standardsPlans]);
      before.forEach(([table, values]) =>
        expect(rows.get(table)).toEqual(values)
      );
      expect(mocks.assessment).not.toHaveBeenCalled();
      expect(mocks.evidence).not.toHaveBeenCalled();
      expect(mocks.audit).toHaveBeenCalledWith(
        actor.id,
        actor.fullName,
        "standards_plan_saved",
        "standards_plans",
        100,
        null,
        expect.any(String)
      );
      const metadata = JSON.parse(mocks.audit.mock.calls[0][6]);
      expect(metadata).toMatchObject({
        scopeKey: "corporate",
        standardId: standard.id,
        mode: value.mode,
      });
      expect(metadata).not.toHaveProperty("status");
      expect(metadata).not.toHaveProperty("reviewedBy");
    }
  );
  it("trims bounded notes and responsible metadata", async () => {
    const saved = await persistStandardsPlan(
      actor,
      input({
        responsible: "  QA team  ",
        notes: "  Preparation, not submission  ",
      })
    );
    expect(saved).toMatchObject({
      responsible: "QA team",
      notes: "Preparation, not submission",
    });
  });
  it("upserts exactly one corporate goal per norm and audits the old value", async () => {
    rows.set(standardsPlans, [
      plan(),
      plan({ id: 98, scopeKey: "project-1", notes: "Legacy private" }),
    ]);
    const saved = await persistStandardsPlan(actor, input({ mode: "now" }));
    expect(saved).toMatchObject({
      id: 99,
      mode: "now",
      startedAt: NOW,
      targetYear: null,
      targetAt: null,
    });
    expect(rows.get(standardsPlans)).toHaveLength(2);
    expect(rows.get(standardsPlans)![1].notes).toBe("Legacy private");
    expect(JSON.parse(mocks.audit.mock.calls[0][5])).toMatchObject({
      id: 99,
      mode: "year",
      targetYear: 2027,
    });
    for (const op of operations.filter(
      op => op.table === standardsPlans && op.kind === "select"
    )) {
      expect(op.condition.conditions).toEqual(
        expect.arrayContaining([
          { column: standardsPlans.scopeKey, value: "corporate", op: "eq" },
          { column: standardsPlans.standardId, value: standard.id, op: "eq" },
        ])
      );
    }
  });
  it("preserves the start of an existing active goal on metadata edits", async () => {
    rows.set(standardsPlans, [
      plan({ mode: "now", targetYear: null, startedAt: TODAY }),
    ]);
    const saved = await persistStandardsPlan(
      actor,
      input({ mode: "now", notes: "Updated metadata" })
    );
    expect(saved.startedAt).toBe(TODAY);
    expect(rows.get(standardsPlans)).toHaveLength(1);
  });
  it("clears startedAt when rescheduling and starts freshly when activated again", async () => {
    rows.set(standardsPlans, [
      plan({ mode: "now", targetYear: null, startedAt: TODAY }),
    ]);
    expect(
      (
        await persistStandardsPlan(
          actor,
          input({ mode: "year", targetYear: 2027 })
        )
      ).startedAt
    ).toBeNull();
    vi.setSystemTime(NOW + 1000);
    expect(
      (await persistStandardsPlan(actor, input({ mode: "now" }))).startedAt
    ).toBe(NOW + 1000);
    expect(rows.get(standardsPlans)).toHaveLength(1);
  });
  it("missing corporate scope aborts without a plan or audit", async () => {
    rows.set(standardsScopes, [{ scopeKey: "project-1" }]);
    await expect(persistStandardsPlan(actor, input())).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    expect(operations).toHaveLength(1);
    expect(rows.get(standardsPlans)).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("audit failure rolls back the goal instead of claiming success", async () => {
    rows.set(standardsPlans, [plan()]);
    mocks.audit.mockRejectedValue(new Error("Audit failed"));
    await expect(
      persistStandardsPlan(actor, input({ mode: "now" }))
    ).rejects.toThrow("Audit failed");
    expect(rows.get(standardsPlans)).toEqual([plan()]);
    expect(rows.get(standardsAssessments)).toEqual([
      { id: 40, status: "verified", reviewedBy: 3 },
    ]);
  });
  it("unavailable database fails closed on writes and reads", async () => {
    mocks.getDb.mockResolvedValue(null);
    await expect(persistStandardsPlan(actor, input())).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    await expect(loadStandardsPlans()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("separate read-only plan loader", () => {
  it("returns absent goals as an empty list, without fabricated plans or writes", async () => {
    await expect(loadStandardsPlans()).resolves.toEqual([]);
    expect(operations.every(op => op.kind === "select")).toBe(true);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("queries corporate scope only, bounds results and projects only plan contract fields", async () => {
    rows.set(standardsPlans, [
      plan({ createdAt: new Date(NOW), extraSecret: "not exposed" }),
      plan({ id: 98, scopeKey: "project-1", notes: "Private" }),
      plan({ id: 97, standardId: "unknown-iso" }),
    ]);
    const result = await loadStandardsPlans();
    expect(result).toEqual([plan()]);
    const op = operations.find(op => op.table === standardsPlans)!;
    expect(op).toMatchObject({
      kind: "select",
      condition: {
        column: standardsPlans.scopeKey,
        value: "corporate",
        op: "eq",
      },
      limit: STANDARD_CATALOG.length,
    });
    expect(operations.every(op => op.kind === "select")).toBe(true);
  });
  it("filters noncorporate rows in depth even when a query loses its filter", async () => {
    mocks.getDb.mockResolvedValue(fakeDatabase(true));
    rows.set(standardsPlans, [
      plan(),
      plan({ id: 98, scopeKey: "project-1" }),
      plan({ id: 97, scopeKey: undefined }),
    ]);
    expect((await loadStandardsPlans()).map(row => row.id)).toEqual([99]);
  });
  it("rejects missing corporate scope rather than fabricating an empty workspace", async () => {
    rows.set(standardsScopes, []);
    await expect(loadStandardsPlans()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    await expect(caller().workspace({})).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
  it("does not swallow a missing plans table or query failure", async () => {
    const db = fakeDatabase();
    const select = db.select;
    db.select = (fields?: any) => ({
      from: (table: any) => {
        if (table === standardsPlans) throw new Error("Missing plans table");
        return select(fields).from(table);
      },
    });
    mocks.getDb.mockResolvedValue(db);
    await expect(caller().workspace({})).rejects.toThrow("Missing plans table");
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
