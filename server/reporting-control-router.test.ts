import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  database: vi.fn(),
  workspace: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("./reporting-control-data", () => ({
  controlDatabase: mocks.database,
  loadControlWorkspace: mocks.workspace,
}));
vi.mock("./db", () => ({ insertAuditLog: mocks.audit }));
import {
  createReportingControlRouter,
  controlEventInput,
  controlRequirementInput,
  controlWorkspaceInput,
} from "./reporting-control-router";
import { calendarEvents, reportingRequirements } from "../drizzle/schema";
function context(role = "admin"): TrpcContext {
  return {
    user: {
      id: 1,
      role,
      accountStatus: "active",
      name: "Admin",
      totpEnabled: 1,
      mustChangePassword: 0,
    },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext;
}
const rule = () => ({
  projectId: 1,
  kind: "weekly_gc" as const,
  companyId: null,
  ownerId: null,
  label: "GC deadline",
  active: true,
  dueDay: 1,
  graceDays: 0,
  cadence: "weekly" as const,
  startAt: Date.UTC(2026, 10, 1),
  endAt: null,
  expectedCount: 1,
});
const event = () => ({
  projectId: 1,
  name: "Manual deadline",
  dueAt: Date.UTC(2026, 10, 10),
  ownerId: null,
  deliveredAt: null,
});
let selects: any[][], writes: { table: unknown; data: unknown }[];
function database() {
  const db: any = {
    select: () => {
      const result = selects.shift() ?? [];
      const chain: any = {
        from: () => chain,
        leftJoin: () => chain,
        innerJoin: () => chain,
        where: () => chain,
        limit: async () => result,
      };
      return chain;
    },
    insert: (table: unknown) => ({
      values: (data: unknown) => {
        writes.push({ table, data });
        const result: any = Promise.resolve([{ insertId: 100 }]);
        result.onDuplicateKeyUpdate = async () => [];
        return result;
      },
    }),
    update: (table: unknown) => ({
      set: (data: unknown) => ({
        where: async () => {
          writes.push({ table, data });
          return [];
        },
      }),
    }),
    transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return db;
}
function caller(
  role = "admin",
  access = vi.fn(async (_user: unknown, id: number) => {
    if (id !== 1) throw new TRPCError({ code: "FORBIDDEN" });
    return { id };
  })
) {
  return {
    api: createReportingControlRouter({
      assertProjectAccess: access,
    }).createCaller(context(role)),
    access,
  };
}
beforeEach(() => {
  selects = [];
  writes = [];
  vi.clearAllMocks();
  mocks.database.mockImplementation(async () => database());
  mocks.workspace.mockResolvedValue({ tasks: [], projects: [] });
});
describe("control room authorization", () => {
  it.each([
    "dono_obra",
    "pm",
    "raa",
    "ee",
    "ee_partner",
    "observador",
    "rap",
    "user",
  ])("rejects role %s for reads and every mutation", async role => {
    const { api } = caller(role);
    const operations = [
      () => api.workspace({ projectId: null, year: 2026, month: 11 }),
      () =>
        api.saveDefaults({
          weeklyGcDueDay: 1,
          weeklyKpiDueDay: 1,
          monthlyDueDay: 10,
          graceDays: 0,
        }),
      () => api.saveRequirement(rule()),
      () => api.deleteRequirement({ id: 1, projectId: 1 }),
      () => api.saveEvent(event()),
      () => api.event({ id: 1, projectId: 1 }),
    ];
    for (const operation of operations)
      await expect(operation()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.database).not.toHaveBeenCalled();
    expect(mocks.workspace).not.toHaveBeenCalled();
  });
  it("rejects unauthenticated access", async () => {
    const api = createReportingControlRouter({
      assertProjectAccess: async () => null,
    }).createCaller({ ...context(), user: null });
    await expect(
      api.workspace({ projectId: 1, year: 2026, month: 11 })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("scopes single-project workspace and allows explicit global Admin view", async () => {
    const { api, access } = caller();
    await api.workspace({
      projectId: 1,
      year: 2026,
      month: 11,
      asOf: Date.UTC(2026, 10, 2),
      projectCursor: 3,
    });
    expect(access).toHaveBeenCalledWith(
      expect.objectContaining({ role: "admin" }),
      1
    );
    expect(mocks.workspace).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 1, asOf: Date.UTC(2026, 10, 2) })
    );
    await api.workspace({ projectId: null, year: 2026, month: 11 });
    expect(access).toHaveBeenCalledTimes(1);
    await expect(
      api.workspace({ projectId: 2, year: 2026, month: 11 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("does not trust projectId when editing/deleting requirements", async () => {
    const { api } = caller();
    selects = [[{ id: 4, projectId: 2, kind: "weekly_gc" }]];
    await expect(
      api.saveRequirement({ ...rule(), id: 4 })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toHaveLength(0);
    selects = [[]];
    await expect(
      api.deleteRequirement({ id: 4, projectId: 1 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("rejects an inactive/unassigned owner", async () => {
    const { api } = caller();
    selects = [[]];
    await expect(
      api.saveRequirement({ ...rule(), ownerId: 7 })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toHaveLength(0);
  });
  it("rejects out-of-scope company and non-EE for GC", async () => {
    const { api } = caller();
    selects = [[]];
    await expect(
      api.saveRequirement({ ...rule(), companyId: 7 })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    selects = [[{ id: 7, type: "ee_partner" }]];
    await expect(
      api.saveRequirement({ ...rule(), companyId: 7 })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("creates explicit deadline without generating company assignments", async () => {
    const { api } = caller();
    const result = await api.saveRequirement(rule());
    expect(result.id).toBe(100);
    expect(writes).toHaveLength(1);
    expect(writes[0].table).toBe(reportingRequirements);
    expect(writes[0].data).toMatchObject({
      createdBy: 1,
      updatedBy: 1,
      companyId: null,
    });
    expect(mocks.audit).toHaveBeenCalled();
  });
  it("links custom one-off deadline to a real calendar event", async () => {
    const { api } = caller();
    await api.saveRequirement({
      ...rule(),
      kind: "custom",
      cadence: "one_off",
      dueDay: 10,
    });
    expect(writes).toHaveLength(2);
    expect(writes[1].table).toBe(calendarEvents);
    expect(writes[1].data).toMatchObject({
      sourceType: "reporting_control",
      sourceId: 100,
      projectId: 1,
      nextDate: rule().startAt,
    });
  });
  it("creates and edits manual calendar date and responsible without touching GC", async () => {
    const { api } = caller();
    await api.saveEvent(event());
    expect(writes[0].table).toBe(calendarEvents);
    expect(writes[0].data).toMatchObject({
      sourceType: "reporting_control_manual",
      projectId: 1,
    });
    writes = [];
    selects = [
      [{ id: 9, name: "RAA assigned", role: "raa", projectId: 1 }],
      [{ id: 4, projectId: 1, sourceType: "reporting_control_manual" }],
    ];
    await api.saveEvent({
      ...event(),
      id: 4,
      ownerId: 9,
      dueAt: Date.UTC(2026, 10, 12),
    });
    expect(writes[0].data).toMatchObject({
      ownerId: 9,
      nextDate: Date.UTC(2026, 10, 12),
      ownerName: "RAA assigned",
    });
  });
  it("prevents editing events generated by other modules", async () => {
    const { api } = caller();
    selects = [[{ id: 4, projectId: 1, sourceType: "monitoring_plan" }]];
    await expect(api.saveEvent({ ...event(), id: 4 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(writes).toHaveLength(0);
  });
  it("archives a deadline and linked event, preserving history", async () => {
    const { api } = caller();
    selects = [[{ id: 4, projectId: 1 }]];
    await api.deleteRequirement({ id: 4, projectId: 1 });
    expect(writes[0].data).toMatchObject({ active: false, updatedBy: 1 });
    expect(writes[1].data).toEqual({ active: 0 });
  });
});
describe("control room input validation", () => {
  it("validates integer cadence days, grace and ranges", () => {
    for (const input of [
      { dueDay: 8 },
      { graceDays: 61 },
      { graceDays: -1 },
      { expectedCount: 2 },
      { dueDay: 1.5 },
      { endAt: 1 },
      { cadence: "monthly" },
      { kind: "monthly_inspection", cadence: "monthly", companyId: 4 },
    ])
      expect(
        controlRequirementInput.safeParse({ ...rule(), ...input }).success
      ).toBe(false);
    expect(
      controlRequirementInput.safeParse({ ...rule(), dueDay: 7, graceDays: 60 })
        .success
    ).toBe(true);
  });
  it("prevents implicit recurring custom completion and requires real delivery date", () => {
    expect(
      controlRequirementInput.safeParse({ ...rule(), kind: "custom" }).success
    ).toBe(false);
    expect(
      controlEventInput.safeParse({ ...event(), status: "reported" }).success
    ).toBe(false);
    expect(
      controlEventInput.safeParse({
        ...event(),
        status: "reported",
        deliveredAt: Date.UTC(2026, 10, 3),
      }).success
    ).toBe(true);
  });
  it("requires explicit nullable project scope and bounds year/month", () => {
    expect(
      controlWorkspaceInput.safeParse({ year: 2026, month: 11 }).success
    ).toBe(false);
    expect(
      controlWorkspaceInput.safeParse({
        projectId: null,
        year: 2026,
        month: 13,
      }).success
    ).toBe(false);
    expect(
      controlWorkspaceInput.safeParse({
        projectId: null,
        year: 2026,
        month: 11,
      }).success
    ).toBe(true);
  });
});
