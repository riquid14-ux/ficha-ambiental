import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  assignments: vi.fn(),
  projects: vi.fn(),
  user: vi.fn(),
  projectUsers: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  getUserProjects: mocks.assignments,
  getAllProjects: mocks.projects,
  getUserById: mocks.user,
  getProjectUsers: mocks.projectUsers,
  insertAuditLog: mocks.audit,
}));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ op: "eq", column, value }),
  and: (...conditions: any[]) => ({ op: "and", conditions }),
}));
import { appSettings, calendarEvents, kpiMetrics } from "../drizzle/schema";
import {
  createKpiForecastRouter,
  forecastWorkspaceInput,
} from "./kpi-forecast-router";
import {
  createForecastData,
  forecastEventSchema,
  forecastSettingsSchema,
  parseForecastEvent,
} from "./kpi-forecast-data";
import { WEEK_MS, isoWeek } from "../shared/kpi-forecast";
const rows = new Map<any, any[]>(),
  operations: any[] = [];
const matches = (row: any, c: any): boolean =>
  !c ||
  (c.op === "and"
    ? c.conditions.every((v: any) => matches(row, v))
    : row[c.column.name] === c.value);
function fakeDatabase() {
  return {
    select: () => ({
      from: (table: any) => {
        let condition: any, cap: number | undefined;
        const query: any = {
          where: (c: any) => {
            condition = c;
            return query;
          },
          orderBy: () => query,
          limit: (n: number) => {
            cap = n;
            return query;
          },
          then: (resolve: any) => {
            operations.push({ kind: "select", table, condition });
            resolve(
              (rows.get(table) ?? [])
                .filter(r => matches(r, condition))
                .slice(0, cap)
            );
          },
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) => {
        operations.push({ kind: "insert", table, value });
        const promise: any = Promise.resolve([{ insertId: 99 }]);
        promise.onDuplicateKeyUpdate = (set: any) => {
          operations.push({ kind: "upsert", table, set });
          return Promise.resolve();
        };
        return promise;
      },
    }),
    update: (table: any) => ({
      set: (value: any) => ({
        where: async (condition: any) => {
          operations.push({ kind: "update", table, value, condition });
        },
      }),
    }),
    execute: async (query: any) => {
      operations.push({ kind: "execute", query });
      return [[]];
    },
  };
}
const context = (role = "pm"): TrpcContext => ({
  user: {
    id: 50,
    role,
    accountStatus: "active",
    totpEnabled: 1,
    mustChangePassword: 0,
    name: "Test",
  } as any,
  req: { protocol: "https", headers: {} } as any,
  res: {} as any,
});
const project = { id: 1, name: "Allowed", code: "SIN02" },
  second = { id: 2, name: "Second", code: "SIN03" };
let assertAccess: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  operations.length = 0;
  mocks.getDb.mockResolvedValue(fakeDatabase());
  mocks.assignments.mockResolvedValue([
    { projectId: 1, accessModules: '["kpi"]' },
  ]);
  mocks.projects.mockResolvedValue([project, second]);
  mocks.projectUsers.mockResolvedValue([{ userId: 70 }]);
  mocks.audit.mockResolvedValue(undefined);
  rows.set(kpiMetrics, [
    {
      id: 1,
      name: "Water",
      unit: "m³",
      category: "water",
      active: 1,
      inputType: "manual",
    },
  ]);
  assertAccess = vi.fn(async (_user, id, module) => {
    if (module !== "kpi" || id !== 1)
      throw new TRPCError({ code: id === 2 ? "FORBIDDEN" : "NOT_FOUND" });
    return project;
  });
});
describe("forecast access boundaries", () => {
  it("permits only admin, DO and KPI-assigned PM readers", async () => {
    for (const role of ["admin", "dono_obra", "pm"])
      await expect(
        createKpiForecastRouter({ assertProjectModuleAccess: assertAccess })
          .createCaller(context(role))
          .workspace({ projectId: 1 })
      ).resolves.toHaveProperty("result");
    for (const role of ["ee", "ee_partner", "rap", "raa", "observador", "user"])
      await expect(
        createKpiForecastRouter({ assertProjectModuleAccess: assertAccess })
          .createCaller(context(role))
          .workspace({ projectId: 1 })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("requires auth and keeps existing forced-password and 2FA checks", async () => {
    const api = createKpiForecastRouter({
      assertProjectModuleAccess: assertAccess,
    });
    await expect(
      api.createCaller({ ...context(), user: null }).workspace({ projectId: 1 })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    const password = context();
    password.user!.mustChangePassword = 1;
    await expect(
      api.createCaller(password).workspace({ projectId: 1 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("unassigned/nonexistent PM projects have identical denial before project lookup or numeric reads", async () => {
    const caller = createKpiForecastRouter({
      assertProjectModuleAccess: assertAccess,
    }).createCaller(context());
    for (const projectId of [2, 999])
      await expect(caller.workspace({ projectId })).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Sem acesso ao âmbito pedido / Requested scope unavailable.",
      });
    expect(assertAccess).not.toHaveBeenCalled();
    expect(operations).toEqual([]);
  });
  it("honours the injected KPI module restriction even for admin/DO", async () => {
    assertAccess.mockRejectedValue(new TRPCError({ code: "FORBIDDEN" }));
    await expect(
      createKpiForecastRouter({ assertProjectModuleAccess: assertAccess })
        .createCaller(context("admin"))
        .workspace({ projectId: 1 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operations).toEqual([]);
  });
  it("never reads inaccessible comparator consumption or trains and leaks its statistics", async () => {
    mocks.assignments.mockResolvedValue([{ projectId: 1 }, { projectId: 2 }]);
    const service = createForecastData(assertAccess);
    rows.set(appSettings, [
      {
        key: "kpi_forecast_settings:1",
        value: JSON.stringify({
          version: 1,
          metricConfigs: [
            {
              metricId: 1,
              comparables: [
                { projectId: 2, metricId: 1, compatiblePhase: true, weight: 1 },
              ],
            },
          ],
        }),
      },
    ]);
    const workspace = await service.workspace(context().user!, {
      projectId: 1,
    });
    expect(workspace.settings.metricConfigs[0].comparables).toEqual([]);
    expect(workspace.comparatorOptions).toEqual([]);
    expect(workspace.comparators).toEqual([]);
    operations.length = 0;
    await expect(
      service.workspace(context().user!, {
        projectId: 1,
        comparisonProjectIds: [2],
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operations.filter(op => op.kind === "execute")).toEqual([]);
  });
  it("cross-project unavailable and nonexistent comparator IDs have indistinguishable errors", async () => {
    const service = createForecastData(assertAccess);
    for (const id of [2, 999])
      await expect(
        service.workspace(context("admin").user!, {
          projectId: 1,
          comparisonProjectIds: [id],
        })
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Sem acesso ao âmbito pedido / Requested scope unavailable.",
      });
  });
  it("authorized comparisons still require confirmed matching phase; SIN01 never enters construction context", async () => {
    assertAccess.mockImplementation(async (_u, id) =>
      id === 1 ? project : { ...second, code: "SIN01" }
    );
    rows.set(appSettings, [
      {
        key: "kpi_forecast_settings:1",
        value: JSON.stringify({
          version: 1,
          metricConfigs: [
            {
              metricId: 1,
              comparables: [
                { projectId: 2, metricId: 1, compatiblePhase: true, weight: 1 },
              ],
            },
          ],
        }),
      },
    ]);
    const workspace = await createForecastData(assertAccess).workspace(
      context("admin").user!,
      { projectId: 1, comparisonProjectIds: [2] }
    );
    expect(workspace.comparators).toEqual([]);
    expect(workspace.warnings).toContain("comparison_requires_phase_units");
    expect(operations.filter(op => op.kind === "execute")).toHaveLength(2); // only own history + coverage
    operations.length = 0;
    rows.set(appSettings, []);
    assertAccess.mockImplementation(async (_u, id) =>
      id === 1 ? project : second
    );
    const missingPhase = await createForecastData(assertAccess).workspace(
      context("admin").user!,
      { projectId: 1, comparisonProjectIds: [2] }
    );
    expect(missingPhase.comparators).toEqual([]);
    expect(operations.filter(op => op.kind === "execute")).toHaveLength(2);
  });
  it("DO/PM cannot mutate configuration or dates even when assigned", async () => {
    const event = {
      projectId: 1,
      name: "Christmas",
      kind: "christmas" as const,
      firstDate: Date.UTC(2026, 11, 25),
      endDate: Date.UTC(2026, 11, 25),
      confirmed: false,
    };
    for (const role of ["dono_obra", "pm", "ee"]) {
      const caller = createKpiForecastRouter({
        assertProjectModuleAccess: assertAccess,
      }).createCaller(context(role));
      await expect(
        caller.saveSettings({
          projectId: 1,
          settings: { version: 1, metricConfigs: [] },
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(caller.saveEvent(event)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        caller.deleteEvent({ projectId: 1, id: 7 })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(operations).toEqual([]);
  });
});
describe("scoped settings and forecast context events", () => {
  const event = {
    projectId: 1,
    name: "Christmas",
    kind: "christmas" as const,
    notes: "Known by admin",
    firstDate: Date.UTC(2026, 11, 25),
    endDate: Date.UTC(2026, 11, 30),
    confirmed: false,
  };
  it("stores settings only under the namespaced project key", async () => {
    await createForecastData(assertAccess).saveSettings(
      context("admin").user!,
      1,
      { version: 1, metricConfigs: [] }
    );
    expect(operations.find(o => o.kind === "insert").value).toMatchObject({
      key: "kpi_forecast_settings:1",
    });
  });
  it("saved comparable configuration cannot reveal inaccessible project existence", async () => {
    const service = createForecastData(assertAccess);
    for (const id of [2, 999])
      await expect(
        service.saveSettings(context("admin").user!, 1, {
          version: 1,
          metricConfigs: [
            {
              metricId: 1,
              comparables: [
                {
                  projectId: id,
                  metricId: 1,
                  weight: 1,
                  compatiblePhase: true,
                },
              ],
            },
          ],
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operations.filter(o => o.kind === "insert")).toEqual([]);
  });
  it("event update/delete scope includes project AND owned source/category, IDOR denied", async () => {
    rows.set(calendarEvents, [
      {
        id: 7,
        projectId: 2,
        sourceType: "kpi_forecast_event",
        category: "forecast_context",
        active: 1,
      },
      {
        id: 8,
        projectId: 1,
        sourceType: "phase_measure",
        category: "forecast_context",
        active: 1,
      },
    ]);
    const service = createForecastData(assertAccess);
    for (const id of [7, 8, 999]) {
      await expect(
        service.saveEvent(context("admin").user!, { ...event, id })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        service.deleteEvent(context("admin").user!, 1, id)
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(
      operations.filter(o => ["insert", "update"].includes(o.kind))
    ).toEqual([]);
  });
  it("stores dates at UTC midnight, JSON endDate/metadata, no nextDate or recurrence", async () => {
    await createForecastData(assertAccess).saveEvent(
      context("admin").user!,
      event
    );
    const saved = operations.find(
      o => o.kind === "insert" && o.table === calendarEvents
    ).value;
    expect(saved).toMatchObject({
      sourceType: "kpi_forecast_event",
      category: "forecast_context",
      nextDate: null,
      periodicity: null,
      firstDate: event.firstDate,
      active: 1,
    });
    expect(JSON.parse(saved.description)).toMatchObject({
      kind: "christmas",
      notes: "Known by admin",
      endDate: event.endDate,
      confirmed: false,
    });
    expect(parseForecastEvent({ ...saved, id: 99 })).toMatchObject({
      id: 99,
      endDate: event.endDate,
    });
  });
  it("optional owner must be active, have email and explicit project assignment", async () => {
    mocks.user.mockResolvedValue({
      id: 71,
      accountStatus: "active",
      email: "owner@example.invalid",
      name: "Owner",
    });
    await expect(
      createForecastData(assertAccess).saveEvent(context("admin").user!, {
        ...event,
        ownerId: 71,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    mocks.user.mockResolvedValue({
      id: 70,
      accountStatus: "active",
      email: "owner@example.invalid",
      name: "Owner",
    });
    await createForecastData(assertAccess).saveEvent(context("admin").user!, {
      ...event,
      ownerId: 70,
    });
    expect(operations.find(o => o.kind === "insert").value.ownerName).toBe(
      "Owner"
    );
  });
  it("strictly validates IDs, limits, event dates and metadata without prototype/config injection", () => {
    for (const input of [
      { projectId: 0 },
      { projectId: -1 },
      { projectId: 1, horizonWeeks: 13 },
      { projectId: 1, horizonWeeks: 0 },
      { projectId: 1, comparisonProjectIds: [1, 2, 3, 4, 5, 6, 7] },
      { projectId: 1, rawSql: "x" },
    ])
      expect(forecastWorkspaceInput.safeParse(input).success).toBe(false);
    expect(
      forecastSettingsSchema.safeParse({
        version: 1,
        metricConfigs: Array.from({ length: 21 }, (_, i) => ({
          metricId: i + 1,
        })),
      }).success
    ).toBe(false);
    expect(
      forecastEventSchema.safeParse({
        ...event,
        firstDate: event.firstDate + 1,
      }).success
    ).toBe(false);
    expect(
      forecastEventSchema.safeParse({ ...event, endDate: event.firstDate - 1 })
        .success
    ).toBe(false);
    expect(
      forecastEventSchema.safeParse({
        ...event,
        endDate: event.firstDate + 105 * WEEK_MS,
      }).success
    ).toBe(false);
    expect(
      parseForecastEvent({
        id: 1,
        active: 1,
        projectId: 1,
        sourceType: "kpi_forecast_event",
        category: "forecast_context",
        description: "bad json",
      } as any)
    ).toBeNull();
  });
});
