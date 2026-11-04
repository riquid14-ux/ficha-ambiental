import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { StandardPlanInput } from "../shared/standards-types";
const mocks = vi.hoisted(() => ({ getDb: vi.fn(), audit: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb, insertAuditLog: mocks.audit }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
  and: (...conditions: any[]) => ({ conditions }),
}));
import { standardsPlans, standardsScopes } from "../drizzle/schema";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import {
  persistStandardsPlan,
  standardPlanInputSchema,
} from "./standards-plan-data";
const NOW = Date.UTC(2026, 10, 4, 9);
const actor = { id: 1, role: "admin" };
let rows: any[] = [];
let writes: any[] = [];
function fakeDb() {
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let where: any;
        const query: any = {
          where: (value: any) => {
            where = value;
            return query;
          },
          limit: () => query,
          for: () => query,
          then: (resolve: any, reject: any) => {
            const result =
              table === standardsScopes
                ? [{ scopeKey: "corporate" }]
                : rows.filter(row =>
                    where.conditions.every(
                      (condition: any) =>
                        row[condition.column.name] === condition.value
                    )
                  );
            return Promise.resolve(result.map(row => ({ ...row }))).then(
              resolve,
              reject
            );
          },
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) => ({
        onDuplicateKeyUpdate: async ({ set }: any) => {
          expect(table).toBe(standardsPlans);
          writes.push(value);
          if (rows.length) rows[0] = { ...rows[0], ...set };
          else rows.push({ id: 1, ...value });
        },
      }),
    }),
    transaction: async (callback: any) => {
      const previous = structuredClone(rows);
      try {
        return await callback(db);
      } catch (error) {
        rows = previous;
        throw error;
      }
    },
  };
  return db;
}
function input(overrides: Partial<StandardPlanInput> = {}): StandardPlanInput {
  return {
    projectId: null,
    standardId: STANDARD_CATALOG[0].id,
    mode: "unscheduled",
    targetAt: null,
    targetYear: null,
    responsible: null,
    notes: null,
    ...overrides,
  };
}
function existing(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: STANDARD_CATALOG[0].id,
    mode: "now",
    targetYear: null,
    targetAt: null,
    startedAt: NOW - 86_400_000,
    responsible: "QA",
    notes: null,
    selected: true,
    mandatory: true,
    plannedStartAt: Date.UTC(2025, 0, 1),
    updatedBy: 1,
    updatedAt: new Date(NOW),
    ...overrides,
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  rows = [];
  writes = [];
  mocks.getDb.mockResolvedValue(fakeDb());
  mocks.audit.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe("optional corporate roadmap plan validation", () => {
  it("accepts old clients omitting all three fields", () => {
    const parsed = standardPlanInputSchema.parse(input());
    expect(parsed).not.toHaveProperty("selected");
    expect(parsed).not.toHaveProperty("mandatory");
    expect(parsed).not.toHaveProperty("plannedStartAt");
  });
  it.each(["2000-01-01", "2024-02-29", "2100-12-31"])(
    "accepts historical or future valid start %s",
    date => {
      const plannedStartAt = Date.parse(`${date}T00:00:00Z`);
      expect(
        standardPlanInputSchema.safeParse(input({ plannedStartAt })).success
      ).toBe(true);
    }
  );
  it.each([
    ["before 2000", Date.UTC(1999, 11, 31)],
    ["after 2100", Date.UTC(2101, 0, 1)],
    ["not midnight", Date.UTC(2026, 0, 1, 1)],
    ["nonzero seconds", Date.UTC(2026, 0, 1) + 1000],
    ["nonzero milliseconds", Date.UTC(2026, 0, 1) + 1],
    ["fractional", Date.UTC(2026, 0, 1) + 0.5],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["string", "2026-01-01"],
  ])("rejects start %s before DB access", async (_, plannedStartAt) => {
    await expect(
      persistStandardsPlan(actor, input({ plannedStartAt } as any))
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });
  it.each([
    { selected: "true" },
    { selected: null },
    { mandatory: 1 },
    { mandatory: null },
    { selected: false, mandatory: true },
  ])("rejects invalid boolean selection %j", async fields => {
    await expect(
      persistStandardsPlan(actor, input(fields as any))
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("forbids an explicit start after an exact target or the year-end goal", async () => {
    for (const fields of [
      {
        mode: "date",
        targetAt: Date.UTC(2027, 0, 1),
        plannedStartAt: Date.UTC(2027, 0, 2),
      },
      { mode: "year", targetYear: 2027, plannedStartAt: Date.UTC(2028, 0, 1) },
    ])
      await expect(
        persistStandardsPlan(actor, input(fields as any))
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("permits start on the target day and 31 December of the target year", () => {
    expect(
      standardPlanInputSchema.safeParse(
        input({
          mode: "date",
          targetAt: Date.UTC(2027, 0, 1),
          plannedStartAt: Date.UTC(2027, 0, 1),
        })
      ).success
    ).toBe(true);
    expect(
      standardPlanInputSchema.safeParse(
        input({
          mode: "year",
          targetYear: 2027,
          plannedStartAt: Date.UTC(2027, 11, 31),
        })
      ).success
    ).toBe(true);
  });
});

describe("roadmap plan transactional persistence", () => {
  it("new clients persist explicit fields without altering actual startedAt in now mode", async () => {
    const previous = existing();
    rows = [previous];
    const saved = await persistStandardsPlan(
      actor,
      input({
        mode: "now",
        selected: true,
        mandatory: false,
        plannedStartAt: Date.UTC(2024, 0, 1),
      })
    );
    expect(saved).toMatchObject({
      selected: true,
      mandatory: false,
      plannedStartAt: Date.UTC(2024, 0, 1),
      startedAt: previous.startedAt,
    });
    expect(writes).toHaveLength(1);
    expect(JSON.parse(mocks.audit.mock.calls[0][5])).toMatchObject({
      mandatory: true,
    });
    expect(JSON.parse(mocks.audit.mock.calls[0][6])).toMatchObject({
      mandatory: false,
    });
  });
  it("old clients preserve existing selection, mandatory status and editable start", async () => {
    rows = [existing()];
    const saved = await persistStandardsPlan(
      actor,
      input({ mode: "now", notes: "Changed notes" })
    );
    expect(saved).toMatchObject({
      selected: true,
      mandatory: true,
      plannedStartAt: Date.UTC(2025, 0, 1),
      startedAt: NOW - 86_400_000,
    });
  });
  it("defaults old new-record clients to unselected voluntary and no planned start", async () => {
    const saved = await persistStandardsPlan(actor, input());
    expect(saved).toMatchObject({
      selected: false,
      mandatory: false,
      plannedStartAt: null,
    });
  });
  it("allows explicit null to clear start and explicit false to clear both choice flags", async () => {
    rows = [existing()];
    const saved = await persistStandardsPlan(
      actor,
      input({ selected: false, mandatory: false, plannedStartAt: null })
    );
    expect(saved).toMatchObject({
      selected: false,
      mandatory: false,
      plannedStartAt: null,
    });
  });
  it("rejects invalid merged choice flags rather than silently resetting an omitted flag", async () => {
    rows = [existing()];
    const previous = structuredClone(rows);
    await expect(
      persistStandardsPlan(actor, input({ selected: false }))
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(rows).toEqual(previous);
    expect(writes).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
    rows = [existing({ selected: false, mandatory: false })];
    await expect(
      persistStandardsPlan(actor, input({ mandatory: true }))
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toEqual([]);
  });
  it("checks omitted preserved starts against a newly edited target under the lock", async () => {
    rows = [existing({ plannedStartAt: Date.UTC(2029, 0, 1) })];
    const previous = structuredClone(rows);
    await expect(
      persistStandardsPlan(actor, input({ mode: "year", targetYear: 2027 }))
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(rows).toEqual(previous);
    expect(writes).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("rolls back all new fields if audit logging fails", async () => {
    rows = [existing()];
    const previous = structuredClone(rows);
    mocks.audit.mockRejectedValue(new Error("Audit failed"));
    await expect(
      persistStandardsPlan(
        actor,
        input({ selected: false, mandatory: false, plannedStartAt: null })
      )
    ).rejects.toThrow("Audit failed");
    expect(rows).toEqual(previous);
  });
  it("rejects non-admin calls before database access", async () => {
    await expect(
      persistStandardsPlan(
        { id: 2, role: "dono_obra" },
        input({ selected: true })
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });
});
