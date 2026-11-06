import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  loadStandardsPlans,
  persistStandardsPlan,
  standardPlanInputSchema,
} from "./standards-plan-data";
const NOW = Date.UTC(2026, 10, 6, 10);
const fields = ["preparationAt", "internalAuditAt", "externalAuditAt"] as const;
let rows: any[] = [];
let writes: any[] = [];
function fakeDb() {
  const db: any = {
    select: () => ({
      from: (table: any) => {
        let conditions: any;
        const query: any = {
          where: (value: any) => {
            conditions = value.conditions ?? [value];
            return query;
          },
          limit: () => query,
          for: () => query,
          then: (resolve: any, reject: any) =>
            Promise.resolve(
              table === standardsScopes
                ? [{ scopeKey: "corporate" }]
                : rows
                    .filter(row =>
                      conditions.every(
                        (condition: any) =>
                          row[condition.column.name] === condition.value
                      )
                    )
                    .map(row => ({ ...row }))
            ).then(resolve, reject),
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
function existing() {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: STANDARD_CATALOG[0].id,
    mode: "unscheduled",
    targetYear: null,
    targetAt: null,
    startedAt: null,
    responsible: "QA",
    notes: null,
    selected: true,
    mandatory: false,
    plannedStartAt: Date.UTC(2024, 0, 1),
    preparationAt: Date.UTC(2025, 0, 1),
    internalAuditAt: Date.UTC(2027, 0, 1),
    externalAuditAt: Date.UTC(2027, 1, 1),
    updatedBy: 1,
    updatedAt: new Date(NOW),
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

describe("optional preparation milestones", () => {
  it("preserves all omitted dates and selection for older clients", async () => {
    const parsed = standardPlanInputSchema.parse(input());
    for (const field of fields) expect(parsed).not.toHaveProperty(field);
    rows = [existing()];
    const saved = await persistStandardsPlan(
      { id: 1, role: "admin" },
      input({ notes: "Updated notes" })
    );
    for (const field of fields) expect(saved[field]).toBe(existing()[field]);
    expect(saved.selected).toBe(true);
    expect(JSON.parse(mocks.audit.mock.calls[0][6]).externalAuditAt).toBe(
      existing().externalAuditAt
    );
  });
  it("does not invent dates or selection on an older new-record request", async () => {
    const saved = await persistStandardsPlan({ id: 1, role: "admin" }, input());
    for (const field of fields) expect(saved[field]).toBeNull();
    expect(saved.selected).toBe(false);
    expect(saved.startedAt).toBeNull();
  });
  it("clears one explicit null while preserving omitted dates", async () => {
    rows = [existing()];
    const saved = await persistStandardsPlan(
      { id: 1, role: "admin" },
      input({ internalAuditAt: null })
    );
    expect(saved.internalAuditAt).toBeNull();
    expect(saved.preparationAt).toBe(existing().preparationAt);
    expect(saved.externalAuditAt).toBe(existing().externalAuditAt);
  });
  it("reads dates without writing or claiming any audit result", async () => {
    rows = [existing()];
    const [saved] = await loadStandardsPlans();
    expect(saved.externalAuditAt).toBe(existing().externalAuditAt);
    expect(saved).not.toHaveProperty("certified");
    expect(saved).not.toHaveProperty("completed");
    expect(writes).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it.each(fields)(
    "rejects non-midnight %s before database access",
    async field => {
      await expect(
        persistStandardsPlan({ id: 1, role: "admin" }, input({ [field]: NOW }))
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it.each([
    Date.UTC(1999, 11, 31),
    Date.UTC(2101, 0, 1),
    NaN,
    Infinity,
    0.5,
    "2027-01-01",
  ])("rejects invalid milestone %s", value => {
    for (const field of fields)
      expect(
        standardPlanInputSchema.safeParse(input({ [field]: value } as any))
          .success
      ).toBe(false);
  });
  it("accepts historical dates, missing intermediate stages and same-day milestones", () => {
    expect(
      standardPlanInputSchema.safeParse(
        input({
          plannedStartAt: Date.UTC(2024, 0, 1),
          preparationAt: Date.UTC(2024, 0, 1),
          internalAuditAt: null,
          externalAuditAt: Date.UTC(2024, 0, 1),
        })
      ).success
    ).toBe(true);
  });
  it.each([
    {
      preparationAt: Date.UTC(2028, 0, 1),
      internalAuditAt: Date.UTC(2027, 0, 1),
    },
    {
      internalAuditAt: Date.UTC(2028, 0, 1),
      externalAuditAt: Date.UTC(2027, 0, 1),
    },
    { mode: "year", targetYear: 2027, externalAuditAt: Date.UTC(2028, 0, 1) },
    {
      mode: "date",
      targetAt: Date.UTC(2027, 0, 1),
      preparationAt: Date.UTC(2027, 0, 2),
    },
  ])(
    "rejects inconsistent explicit order %j before accessing DB",
    async overrides => {
      await expect(
        persistStandardsPlan({ id: 1, role: "admin" }, input(overrides as any))
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it("revalidates preserved dates inside the transaction when the target changes", async () => {
    rows = [existing()];
    const previous = structuredClone(rows);
    await expect(
      persistStandardsPlan(
        { id: 1, role: "admin" },
        input({ mode: "date", targetAt: Date.UTC(2026, 11, 1) })
      )
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toEqual([]);
    expect(rows).toEqual(previous);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("rolls back milestone writes on audit failure", async () => {
    rows = [existing()];
    const previous = structuredClone(rows);
    mocks.audit.mockRejectedValue(new Error("Audit unavailable"));
    await expect(
      persistStandardsPlan(
        { id: 1, role: "admin" },
        input({ preparationAt: null })
      )
    ).rejects.toThrow("Audit unavailable");
    expect(rows).toEqual(previous);
  });
  it("rejects non-admin milestone writes before DB access", async () => {
    await expect(
      persistStandardsPlan(
        { id: 2, role: "dono_obra" },
        input({ preparationAt: Date.UTC(2027, 0, 1) })
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
