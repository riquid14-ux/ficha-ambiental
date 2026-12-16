import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type {
  User,
  KpiMetric,
  LeedCertification,
  LeedCredit,
} from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  listMonthlyReports: vi.fn(),
  getSiteReportCompanies: vi.fn(),
  enrichSiteReportList: vi.fn(),
  loadControlWorkspace: vi.fn(),
}));
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  getAllProjects: vi.fn(),
  getUserProjects: vi.fn(),
}));
vi.mock("./monthly-inspection-data", () => ({
  listMonthlyReports: mocks.listMonthlyReports,
}));
vi.mock("./leed-site-reports-data", () => ({
  getSiteReportCompanies: mocks.getSiteReportCompanies,
  enrichSiteReportList: mocks.enrichSiteReportList,
}));
vi.mock("./reporting-control-data", () => ({
  loadControlWorkspace: mocks.loadControlWorkspace,
}));
import {
  createDashboardIntelligenceRouter,
  createDashboardIntelligenceService,
  dashboardIntelligenceInput,
  type DashboardIntelligenceDependencies,
} from "./dashboard-intelligence-router";
import {
  DASHBOARD_SOURCE_LIMIT,
  DashboardSourceLimited,
  aggregateDashboardCalendar,
  aggregateDashboardIso,
  aggregateDashboardKpi,
  aggregateDashboardLeed,
  aggregateDashboardPhases,
  aggregateDashboardWaste,
  aggregateDashboardWeekly,
  dashboardIntelligenceLoaders,
  dashboardText,
  dashboardTimestamp,
  withinDashboardLimit,
  type DashboardIntelligenceLoaders,
  type DashboardProject,
} from "./dashboard-intelligence-data";
import * as schema from "../drizzle/schema";

const asOf = Date.UTC(2026, 10, 5);
const input = { projectId: 1, year: 2026, month: 11 };
const admin = {
  id: 10,
  role: "admin",
  companyId: null,
  totpEnabled: 1,
  mustChangePassword: 0,
} as User;
const user = (role: User["role"]) => ({ ...admin, role });
const project = (
  id = 1,
  enabledModules = '["dashboard","timeline","ficha","residuos","kpi","calendar","leed"]'
): DashboardProject => ({
  id,
  code: `SIN${id + 1}`,
  name: `Projeto ${id}`,
  enabledModules,
  active: 1,
});
function harness(projects: DashboardProject[] = [project()]) {
  const sourceNames = [
    "phases",
    "weekly",
    "monthly",
    "kpi",
    "waste",
    "leed",
    "siteReports",
    "operation",
    "certifications",
    "reporting",
    "calendar",
  ] as const;
  const loaders: Partial<DashboardIntelligenceLoaders> = Object.fromEntries(
    sourceNames.map(name => [name, vi.fn(async () => null)])
  );
  loaders.listProjects = vi.fn(async () => projects);
  loaders.pmModules = vi.fn(async () => '["dashboard","ficha"]');
  loaders.corporate = vi.fn(async () => ({
    iso: [],
    calendar: { events: [] },
  }));
  const deps: DashboardIntelligenceDependencies = {
    assertProjectAccess: vi.fn(async (_user, id) => {
      const found = projects.find(p => p.id === id);
      if (!found) throw new TRPCError({ code: "FORBIDDEN" });
      return found;
    }),
    assertProjectModuleAccess: vi.fn(async () => undefined),
    assertProjectFeatureAccess: vi.fn(async () => undefined),
    loaders,
    now: () => asOf,
  };
  const caller = (actor: User | null) =>
    createDashboardIntelligenceRouter(deps).createCaller({
      user: actor,
      req: { protocol: "https", headers: {} },
      res: {},
    } as TrpcContext);
  return {
    deps,
    loaders,
    caller,
    service: createDashboardIntelligenceService(deps),
  };
}
function fakeDatabase(data: Map<unknown, unknown[]>) {
  const operations: {
    table: unknown;
    projection: unknown;
    condition?: unknown;
    cap?: number;
  }[] = [];
  const connection = {
    select(projection?: unknown) {
      const operation = {
        table: undefined as unknown,
        projection,
        condition: undefined as unknown,
        cap: undefined as number | undefined,
      };
      const query: any = {
        from(table: unknown) {
          operation.table = table;
          return query;
        },
        innerJoin() {
          return query;
        },
        leftJoin() {
          return query;
        },
        where(condition: unknown) {
          operation.condition = condition;
          return query;
        },
        orderBy() {
          return query;
        },
        limit(cap: number) {
          operation.cap = cap;
          return query;
        },
        then(resolve: (value: unknown) => void) {
          operations.push(operation);
          resolve((data.get(operation.table) ?? []).slice(0, operation.cap));
        },
      };
      return query;
    },
  };
  return { connection, operations };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getDb.mockResolvedValue(null);
});

describe("dashboard intelligence authentication and project authorization", () => {
  it("requires an authenticated user and rejects portfolio zero instead of treating it as null", async () => {
    const h = harness();
    await expect(h.caller(null).workspace(input)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      h.caller(admin).workspace({ ...input, projectId: 0 })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(
      dashboardIntelligenceInput.safeParse({ ...input, projectId: null })
        .success
    ).toBe(true);
    expect(
      dashboardIntelligenceInput.safeParse({ ...input, projectCursor: -1 })
        .success
    ).toBe(false);
    expect(h.deps.assertProjectAccess).not.toHaveBeenCalled();
  });
  it.each(["ee", "ee_partner", "raa", "rap", "user"] as const)(
    "does not expand Dashboard navigation to %s",
    async role => {
      const h = harness();
      await expect(h.caller(user(role)).workspace(input)).rejects.toMatchObject(
        { code: "FORBIDDEN" }
      );
      expect(h.deps.assertProjectAccess).not.toHaveBeenCalled();
      expect(h.loaders.weekly).not.toHaveBeenCalled();
    }
  );
  it.each(["pm", "observador"] as const)(
    "reserves portfolio to admin/DO, not %s",
    async role => {
      const h = harness();
      await expect(
        h.caller(user(role)).workspace({ ...input, projectId: null })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(h.loaders.listProjects).not.toHaveBeenCalled();
    }
  );
  it("does not read any source when project or dashboard module access fails", async () => {
    const h = harness();
    await expect(
      h.caller(admin).workspace({ ...input, projectId: 99 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    vi.mocked(h.deps.assertProjectModuleAccess).mockRejectedValue(
      new TRPCError({ code: "FORBIDDEN" })
    );
    await expect(h.caller(admin).workspace(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    for (const name of ["weekly", "kpi", "waste", "corporate"] as const)
      expect(h.loaders[name]).not.toHaveBeenCalled();
  });
  it("limits Observador to project weekly and never expands SIN01 access", async () => {
    const h = harness([project(), { ...project(2, '["dashboard","timeline","ficha","residuos","kpi","calendar","leed","operacao"]'), code: "SIN01" }]);
    vi.mocked(h.loaders.weekly!).mockResolvedValue({
      total: 0,
      approved: 0,
      review: 0,
      rejected: 0,
      draft: 0,
      series: [],
      companies: [],
    });
    const result = await h.caller(user("observador")).workspace(input);
    expect(result.projects[0].weekly.state).toBe("ready");
    for (const name of [
      "phases",
      "monthly",
      "kpi",
      "waste",
      "leed",
      "siteReports",
      "reporting",
      "calendar",
    ] as const)
      expect(result.projects[0][name]).toEqual({
        state: "restricted",
        data: null,
      });
    await expect(
      h.caller(user("observador")).workspace({ ...input, projectId: 2 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(h.loaders.corporate).not.toHaveBeenCalled();
  });
  it("authorizes all candidates, reads at most twelve projects per cursor page, and emits corporate once", async () => {
    const candidates = Array.from({ length: 16 }, (_, index) =>
      project(index + 1)
    );
    const h = harness(candidates);
    vi.mocked(h.deps.assertProjectAccess).mockImplementation(
      async (_user, id) => {
        if (id === 3) throw new TRPCError({ code: "FORBIDDEN" });
        return candidates.find(p => p.id === id)!;
      }
    );
    const first = await h
      .caller(admin)
      .workspace({ ...input, projectId: null });
    expect(first.projects).toHaveLength(12);
    expect(first.totalAccessibleProjects).toBe(15);
    expect(first.nextProjectCursor).toBe(13);
    expect(h.loaders.weekly).toHaveBeenCalledTimes(12);
    expect(h.loaders.weekly).not.toHaveBeenCalledWith(
      expect.objectContaining({ project: expect.objectContaining({ id: 3 }) })
    );
    expect(h.loaders.corporate).toHaveBeenCalledTimes(1);
    expect(first.projects.every(p => !("corporate" in p))).toBe(true);
    const second = await h.caller(user("dono_obra")).workspace({
      ...input,
      projectId: null,
      projectCursor: first.nextProjectCursor!,
    });
    expect(second.projects.map(p => p.id)).toEqual([14, 15, 16]);
    expect(second.nextProjectCursor).toBeNull();
    expect(second.totalAccessibleProjects).toBe(15);
  });
  it("uses optional authorized IDs, still checks each project, and never loads corporate in project mode", async () => {
    const h = harness([project(), project(2)]);
    h.deps.getAccessibleProjectIds = vi.fn(async () => [2, 2]);
    const service = createDashboardIntelligenceService(h.deps);
    const result = await service.workspace(admin, {
      ...input,
      projectId: null,
    });
    expect(result.projects.map(p => p.id)).toEqual([2]);
    expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(admin, 2);
    expect(h.loaders.listProjects).not.toHaveBeenCalled();
    vi.mocked(h.loaders.corporate!).mockClear();
    const selected = await service.workspace(admin, input);
    expect(selected.corporate).toEqual({ state: "disabled", data: null });
    expect(h.loaders.corporate).not.toHaveBeenCalled();
  });
});

describe("dashboard source state and scoped authorizations", () => {
  it("distinguishes disabled, restricted, unavailable and limited, retaining no fabricated zeros", async () => {
    const h = harness([project(1, '["dashboard","ficha","kpi","residuos"]')]);
    vi.mocked(h.loaders.weekly!).mockRejectedValue(
      new Error("https://private.invalid/file")
    );
    vi.mocked(h.loaders.kpi!).mockRejectedValue(new DashboardSourceLimited());
    vi.mocked(h.loaders.monthly!).mockResolvedValue({ reports: [] });
    vi.mocked(h.deps.assertProjectModuleAccess).mockImplementation(
      async (_user, _id, module) => {
        if (module === "residuos") throw new TRPCError({ code: "FORBIDDEN" });
      }
    );
    const result = (await h.caller(admin).workspace(input)).projects[0];
    expect(result.phases).toEqual({ state: "disabled", data: null });
    expect(result.weekly).toEqual({ state: "unavailable", data: null });
    expect(result.kpi).toEqual({ state: "limited", data: null });
    expect(result.waste).toEqual({ state: "restricted", data: null });
    expect(result.monthly).toEqual({ state: "ready", data: { reports: [] } });
    expect(h.loaders.waste).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("private.invalid");
  });
  it("marks a project without a LEED certification as empty, not a technical failure or zero points", async () => {
    const h = harness();
    const result = await h.caller(admin).workspace(input);
    expect(result.projects[0].leed).toEqual({ state: "empty", data: null });
    expect(result.projects[0].phases).toEqual({ state: "empty", data: null });
    expect(result.scope).toBe("project");
    expect(JSON.stringify(result.projects[0].leed)).not.toContain(
      "plannedPoints"
    );
  });
  it("LEED and site reports remain disabled when ficha is absent", async () => {
    const h = harness([project(1, '["dashboard","kpi"]')]);
    const result = (await h.caller(admin).workspace(input)).projects[0];
    expect(result.leed.state).toBe("disabled");
    expect(result.siteReports.state).toBe("disabled");
    expect(h.loaders.leed).not.toHaveBeenCalled();
    expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalled();
  });
  it("preserves PM documentacao override in LEED and site reports and module overrides for KPI", async () => {
    const h = harness();
    vi.mocked(h.deps.assertProjectFeatureAccess!).mockRejectedValue(
      new TRPCError({ code: "FORBIDDEN" })
    );
    vi.mocked(h.deps.assertProjectModuleAccess).mockImplementation(
      async (_u, _p, module) => {
        if (module === "kpi") throw new TRPCError({ code: "FORBIDDEN" });
      }
    );
    const result = (await h.caller(user("pm")).workspace(input)).projects[0];
    expect(result.leed.state).toBe("restricted");
    expect(result.siteReports.state).toBe("restricted");
    expect(result.kpi.state).toBe("restricted");
    expect(h.loaders.leed).not.toHaveBeenCalled();
    expect(h.loaders.siteReports).not.toHaveBeenCalled();
    expect(h.loaders.kpi).not.toHaveBeenCalled();
    expect(h.deps.assertProjectFeatureAccess).toHaveBeenCalledWith(
      expect.objectContaining({ role: "pm" }),
      1,
      "documentacao"
    );
  });
  it.each(["dono_obra", "pm", "observador"] as const)(
    "never invokes admin reporting for %s",
    async role => {
      const h = harness();
      const result = await h.caller(user(role)).workspace(input);
      expect(result.projects[0].reporting).toEqual({
        state: "restricted",
        data: null,
      });
      expect(h.loaders.reporting).not.toHaveBeenCalled();
    }
  );
  it("SIN01 operation keeps construction sources disabled", async () => {
    const h = harness([{ ...project(1, '["dashboard","timeline","ficha","residuos","kpi","calendar","leed","operacao"]'), code: "SIN01" }]);
    vi.mocked(h.loaders.operation!).mockResolvedValue({
      metrics: [
        {
          code: "pue",
          value: 1.2,
          unit: "ratio",
          measuredAt: asOf,
          isDemo: true,
        },
      ],
      pueSeries: [],
      hasDemo: true,
      coverage: null,
    });
    const result = (await h.caller(admin).workspace(input)).projects[0];
    expect(result.operation.data?.hasDemo).toBe(true);
    for (const name of [
      "weekly",
      "monthly",
      "kpi",
      "leed",
      "siteReports",
    ] as const)
      expect(result[name].state).toBe("disabled");
    expect(h.loaders.weekly).not.toHaveBeenCalled();
  });
  it("never silently truncates overflowing source rows", () => {
    expect(withinDashboardLimit([1, 2], 2)).toEqual([1, 2]);
    expect(() => withinDashboardLimit([1, 2, 3], 2)).toThrow(
      DashboardSourceLimited
    );
  });
});

describe("dashboard real-data semantics", () => {
  it("groups only DCAPE obligations, requires all child completions, and selects a real transition", () => {
    const measure = (id: number, number: string, catalogueScope = "dcape") => ({
      id,
      number,
      description: `Obrigação ${number}`,
      sectionId: 1,
      catalogueScope,
    });
    const result = aggregateDashboardPhases(
      "SIN02",
      [
        measure(1, "PL-1"),
        measure(2, "11"),
        measure(3, "11.1"),
        measure(4, "17"),
        measure(5, "92"),
        measure(6, "EX-1"),
        measure(7, "FC-1"),
        measure(8, "12", "weekly"),
      ],
      [
        { measureId: 1, trackingStatus: "concluido" },
        { measureId: 2, trackingStatus: "concluido" },
        {
          measureId: 3,
          trackingStatus: "em_validacao",
          ownerName: "Responsável",
        },
      ],
      [
        {
          measureId: 3,
          updateText: "Atualização https://private.invalid/doc",
          createdAt: asOf,
        },
      ]
    );
    expect(result.rows.find(row => row.key === "pre_construcao")).toMatchObject(
      { total: 1, completed: 0, pending: 1 }
    );
    expect(result.rows.find(row => row.key === "exploracao")?.total).toBe(1);
    expect(result.current).toBe("pre_construcao");
    expect(result.next).toBe("construcao");
    expect(result.pending.find(row => row.number === "11")).toMatchObject({
      status: "em_validacao",
      owner: "Responsável",
      updatedAt: asOf,
    });
    expect(JSON.stringify(result)).not.toContain("private.invalid");
    expect(
      aggregateDashboardPhases(
        "SIN01",
        [measure(10, "EX-1"), measure(11, "EX-2")],
        [],
        []
      ).rows.map(row => row.key)
    ).toEqual(["exploracao", "desativacao"]);
  });
  it("keeps weekly submissions by week and company and excludes deleted", () => {
    const result = aggregateDashboardWeekly([
      { companyId: 1, companyName: "GC", weekNumber: 3, status: "submitted" },
      { companyId: 1, companyName: "GC", weekNumber: 4, status: "approved" },
      { companyId: 2, companyName: "EE", weekNumber: 4, status: "draft" },
      { companyId: 2, companyName: "EE", weekNumber: 5, status: "deleted" },
    ]);
    expect(result).toMatchObject({
      total: 3,
      approved: 1,
      review: 1,
      draft: 1,
    });
    expect(result.companies[0].lastWeek).toBe(4);
    expect(result.series).toHaveLength(2);
  });
  it("never mixes KPI units, drafts, unknown values, formulae or ratios and returns workforce weekly snapshots", () => {
    const metric = (
      id: number,
      unit: string,
      category = "energy",
      name = "Consumo",
      inputType = "manual"
    ): KpiMetric =>
      ({
        id,
        unit,
        category,
        name,
        nameEn: null,
        inputType,
        formulaType: null,
      }) as KpiMetric;
    const metrics = [
      metric(1, "kWh"),
      metric(2, "MWh"),
      metric(3, "°C", "air_noise", "Temperatura"),
      metric(4, "%"),
      metric(5, "N.º", "workforce", "Trabalhadores em projeto"),
      metric(6, "kg", "emissions", "Carbono", "calculated"),
    ];
    const row = (
      metricId: number,
      weekNumber: number,
      companyId: number,
      value: unknown,
      status = "submitted"
    ) => ({
      submissionId: weekNumber * 10 + companyId,
      companyId,
      metricId,
      weekNumber,
      value,
      status,
    });
    const result = aggregateDashboardKpi(metrics, [
      row(1, 1, 1, "0"),
      row(1, 1, 2, "2,5"),
      row(1, 2, 1, ""),
      row(1, 2, 2, "12garbage"),
      row(1, 1, 3, "1000", "draft"),
      row(2, 1, 1, "0.01"),
      row(3, 1, 1, "20"),
      row(3, 1, 2, "30"),
      row(4, 1, 1, "75"),
      row(5, 1, 1, "10"),
      row(5, 1, 2, "20"),
      row(5, 2, 1, "40"),
      row(6, 1, 1, "999"),
    ]);
    expect(result.metrics[0]).toMatchObject({
      unit: "kWh",
      aggregation: "sum",
      latestValue: null,
      latestWeek: 2,
    });
    expect(result.metrics[0].series).toEqual([
      { week: 1, value: 2.5, contributors: 2 },
      { week: 2, value: null, contributors: 0 },
    ]);
    expect(result.metrics[1].series[0].value).toBe(0.01);
    expect(result.metrics[2]).toMatchObject({
      aggregation: "average",
      latestValue: 25,
    });
    expect(result.metrics[3]).toMatchObject({
      aggregation: "none",
      latestValue: null,
    });
    expect(result.metrics[4]).toMatchObject({
      aggregation: "sum",
      latestValue: 40,
      latestWeek: 2,
    });
    expect(result.metrics[4].series[0].value).toBe(30);
    expect(result.metrics[5]).toMatchObject({
      aggregation: "none",
      latestValue: null,
    });
    expect(result.submittedWeeks).toBe(2);
    expect(result.contributionCount).toBe(4);
  });
  it("sums workers and vehicle counts across companies within each week, never summing the year", () => {
    const workers = {
      id: 1,
      name: "Trabalhadores em projeto",
      nameEn: null,
      category: "workforce",
      unit: "N.º",
      inputType: "manual",
      formulaType: null,
    } as KpiMetric;
    const vehicles = {
      ...workers,
      id: 2,
      category: "transport",
      name: "Veículos elétricos",
    };
    const row = (
      metricId: number,
      companyId: number,
      weekNumber: number,
      value: string
    ) => ({
      submissionId: weekNumber * 10 + companyId,
      metricId,
      companyId,
      weekNumber,
      value,
      status: "submitted",
    });
    const result = aggregateDashboardKpi(
      [workers, vehicles],
      [
        row(1, 1, 1, "10"),
        row(1, 2, 1, "30"),
        row(1, 1, 2, "7"),
        row(1, 2, 2, "8"),
        row(2, 1, 1, "2"),
        row(2, 2, 1, "3"),
      ]
    );
    expect(result.metrics[0].series).toEqual([
      { week: 1, value: 40, contributors: 2 },
      { week: 2, value: 15, contributors: 2 },
    ]);
    expect(result.metrics[0].latestValue).toBe(15);
    expect(result.metrics[0].latestValue).not.toBe(55);
    expect(result.metrics[1]).toMatchObject({
      aggregation: "sum",
      latestValue: 5,
    });
  });
  it("uses collection date year/month and corrected waste quantity including zero, without fallback on invalid correction", () => {
    const row = (
      date: number,
      quantity: string,
      correctedQuantity: string | null,
      destination: schema.WasteEgar["destination"] = "recycled"
    ) => ({
      date,
      quantity,
      correctedQuantity,
      destination,
      lerCode: "17 01 01",
      designation: "Betão",
    });
    const result = aggregateDashboardWaste(
      [
        row(Date.UTC(2026, 0, 4), "10", "2,5"),
        row(Date.UTC(2026, 1, 4), "9", "0", "landfill"),
        row(Date.UTC(2026, 1, 5), "3", "invalid"),
        row(Date.UTC(2026, 1, 6), "1", "", "incinerated"),
        row(Date.UTC(2026, 2, 5), "-2", null),
        row(Date.UTC(2025, 11, 31), "500", null),
      ],
      2026
    );
    expect(result).toMatchObject({ records: 5, tonnes: 3.5, invalid: 2 });
    expect(result.destinations).toContainEqual({ key: "landfill", tonnes: 0 });
    expect(result.months).toEqual([
      { month: 1, tonnes: 2.5, records: 1 },
      { month: 2, tonnes: 1, records: 3 },
      { month: 3, tonnes: 0, records: 1 },
    ]);
    expect(result.streams[0].tonnes).toBe(3.5);
  });
  it("uses exact LEED version and human documentary confirmation, never materials, draft evidence or maximum points", () => {
    const cert = {
      id: 1,
      leedSystem: "LEED v4.1 BD+C: Data Centers",
      targetLevel: "gold",
    } as LeedCertification;
    const credit = (
      id: number,
      title: string,
      technicalStatus: string,
      sourceEvidenceUrl: string | null,
      points = "3"
    ) =>
      ({
        id,
        title,
        category: "Sustainable Sites",
        creditType: "credit",
        availablePoints: 5,
        goldScenarioPoints: points,
        selectedForTarget: true,
        technicalStatus,
        sourceEvidenceUrl,
      }) as LeedCredit;
    const result = aggregateDashboardLeed(cert, [
      credit(1, "Credit A", "conform", "https://private.invalid/evidence"),
      credit(2, "Credit B", "under_review", "https://private.invalid/ai"),
      credit(3, "Credit C", "conform", null),
    ]);
    expect(result).toMatchObject({
      version: cert.leedSystem,
      plannedPoints: 9,
      confirmedPoints: 3,
      maxPoints: 110,
    });
    expect(result.areas[0]).toMatchObject({
      planned: 9,
      confirmed: 3,
      max: 10,
    });
    expect(JSON.stringify(result)).not.toContain("private.invalid");
    expect(() =>
      aggregateDashboardLeed(cert, [credit(1, "Unknown", "conform", null, "?")])
    ).toThrow("Unknown LEED planned points");
  });
  it("separates corporate calendar and project events and applies selected year plus next thirty days only for current year", () => {
    const event = (id: number, projectId: number | null, date: number) => ({
      id,
      projectId,
      name: "Evento",
      nextDate: date,
      firstDate: date,
      status: "pending" as const,
      ownerName: null,
      sourceType: null,
    });
    const now = Date.UTC(2026, 11, 20);
    const rows = [
      event(1, null, Date.UTC(2026, 11, 28)),
      event(2, 1, Date.UTC(2026, 11, 29)),
      event(3, 2, Date.UTC(2026, 11, 30)),
      event(4, 1, Date.UTC(2027, 0, 5)),
      event(5, 1, Date.UTC(2027, 2, 5)),
      event(6, 1, Date.UTC(2025, 11, 25)),
    ];
    expect(
      aggregateDashboardCalendar(rows, null, 2026, now).events.map(
        row => row.id
      )
    ).toEqual([1]);
    expect(
      aggregateDashboardCalendar(rows, 1, 2026, now).events.map(row => row.id)
    ).toEqual([2, 4]);
    expect(
      aggregateDashboardCalendar(rows, 1, 2025, now).events.map(row => row.id)
    ).toEqual([6]);
  });
  it("ISO emits only existing corporate/null-project assessments, never a fabricated zero for every catalogue standard", () => {
    const row = (
      projectId: number | null,
      scopeKey: string,
      requirementId: string,
      status: schema.StandardsAssessmentRow["status"]
    ) => ({
      projectId,
      scopeKey,
      standardId: "iso-9001",
      requirementId,
      status,
    });
    const result = aggregateDashboardIso([
      row(null, "corporate", "1", "verified"),
      row(null, "corporate", "2", "under_review"),
      row(1, "corporate", "3", "verified"),
      row(null, "project:1", "4", "verified"),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: "ISO 9001",
      assessed: 2,
      verified: 1,
      pending: 1,
    });
    expect(aggregateDashboardIso([])).toEqual([]);
    expect(dashboardTimestamp(null)).toBeNull();
    expect(dashboardTimestamp(0)).toBe(0);
    expect(dashboardText("Ver https://private.invalid/a")).toBe("Ver [link]");
  });
});

describe("dashboard database adapters", () => {
  it.each(["dono_obra", "pm"] as const)(
    "calls existing monthly API finalized-only for %s and never reads draft items",
    async role => {
      const reports = [
        {
          id: 1,
          projectId: 1,
          month: 1,
          status: "finalized",
          dueAt: null,
          updatedAt: asOf,
        },
        {
          id: 2,
          projectId: 1,
          month: 2,
          status: "draft",
          dueAt: asOf,
          updatedAt: asOf,
        },
      ];
      mocks.listMonthlyReports.mockResolvedValue(reports);
      const fake = fakeDatabase(
        new Map([
          [
            schema.monthlyInspectionItems,
            [{ reportId: 1, status: "NC", comment: "Avaliado" }],
          ],
        ])
      );
      mocks.getDb.mockResolvedValue(fake.connection);
      const result = await dashboardIntelligenceLoaders.monthly({
        project: project(),
        user: user(role),
        year: 2026,
        month: 11,
        asOf,
      });
      expect(mocks.listMonthlyReports).toHaveBeenCalledWith(1, 2026, true);
      expect(result.reports).toEqual([
        {
          id: 1,
          month: 1,
          status: "finalized",
          evaluated: 1,
          total: 1,
          nc: 1,
          dueAt: null,
          updatedAt: asOf,
        },
      ]);
      expect(fake.operations).toHaveLength(1);
      expect(fake.operations[0].cap).toBe(DASHBOARD_SOURCE_LIMIT + 1);
    }
  );
  it("admin monthly sees drafts, retaining actual assessment semantics instead of weekly conformity", async () => {
    mocks.listMonthlyReports.mockResolvedValue([
      { id: 2, month: 2, status: "draft", dueAt: null, updatedAt: asOf },
    ]);
    const fake = fakeDatabase(
      new Map([
        [
          schema.monthlyInspectionItems,
          [
            { reportId: 2, status: "C", comment: "" },
            { reportId: 2, status: "NC", comment: "Avaliado" },
            { reportId: 2, status: "pendente", comment: null },
          ],
        ],
      ])
    );
    mocks.getDb.mockResolvedValue(fake.connection);
    const result = await dashboardIntelligenceLoaders.monthly({
      project: project(),
      user: admin,
      year: 2026,
      month: 11,
      asOf,
    });
    expect(mocks.listMonthlyReports).toHaveBeenCalledWith(1, 2026, false);
    expect(result.reports[0]).toMatchObject({
      status: "draft",
      evaluated: 1,
      total: 3,
      nc: 1,
    });
  });
  it("uses current asOf and selected month in the existing admin reporting calculator, retaining null due dates", async () => {
    const summary = {
      expected: 1,
      delivered: 0,
      approved: 0,
      late: 0,
      missing: 1,
      pendingReview: 0,
      draft: 0,
      upcoming: 0,
    };
    mocks.loadControlWorkspace.mockResolvedValue({
      summary,
      tasks: [
        {
          id: "1",
          projectId: 1,
          kind: "weekly_gc",
          label: "Ficha",
          companyName: "GC",
          ownerName: null,
          dueAt: null,
          status: "missing",
          sourcePath: "/ficha",
          period: "2026-W44",
        },
      ],
    });
    const context = {
      project: project(),
      user: admin,
      year: 2026,
      month: 11,
      asOf,
    };
    const result = await dashboardIntelligenceLoaders.reporting(context);
    expect(mocks.loadControlWorkspace).toHaveBeenCalledWith({
      projectId: 1,
      year: 2026,
      month: 11,
      asOf,
    });
    expect(result.tasks[0].dueAt).toBeNull();
    mocks.loadControlWorkspace.mockClear();
    await expect(
      dashboardIntelligenceLoaders.reporting({
        ...context,
        user: user("dono_obra"),
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.loadControlWorkspace).not.toHaveBeenCalled();
  });
  it("never turns unavailable database into successful empty-source results", async () => {
    const context = {
      project: project(),
      user: admin,
      year: 2026,
      month: 11,
      asOf,
    };
    for (const loader of [
      "phases",
      "weekly",
      "monthly",
      "kpi",
      "waste",
      "leed",
      "siteReports",
      "operation",
      "calendar",
    ] as const)
      await expect(
        dashboardIntelligenceLoaders[loader](context)
      ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
  it("authorized site company filtering happens before content/photo summaries and returns aggregates only", async () => {
    mocks.getSiteReportCompanies.mockResolvedValue([
      { id: 7, shortName: "GC7" },
    ]);
    const fake = fakeDatabase(
      new Map([
        [
          schema.leedSiteReports,
          [
            {
              id: 1,
              projectId: 1,
              companyId: 7,
              type: "iaq",
              status: "finalized",
              periodStart: asOf,
              periodEnd: asOf,
            },
            {
              id: 2,
              projectId: 1,
              companyId: 8,
              type: "esq",
              status: "draft",
              periodStart: asOf,
              periodEnd: asOf,
            },
          ],
        ],
      ])
    );
    mocks.getDb.mockResolvedValue(fake.connection);
    mocks.enrichSiteReportList.mockImplementation(async rows =>
      rows.map((row: any) => ({
        ...row,
        insight: { assessed: 2, totalItems: 5, activeNC: 1, photos: 3 },
        url: "private url not emitted",
      }))
    );
    const result = await dashboardIntelligenceLoaders.siteReports({
      project: project(),
      user: { ...user("ee"), companyId: 7 },
      year: 2026,
      month: 11,
      asOf,
    });
    expect(mocks.getSiteReportCompanies).toHaveBeenCalledWith(1, 7);
    expect(mocks.enrichSiteReportList).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 1, companyId: 7 })],
      asOf
    );
    expect(result).toMatchObject({ total: 1, finalized: 1, draft: 0 });
    expect(result.reports[0]).toMatchObject({
      companyName: "GC7",
      assessed: 2,
      items: 5,
      nc: 1,
      photos: 3,
    });
    expect(JSON.stringify(result)).not.toContain("private url");
  });
  it("keeps the normal yearly volume of 208 authorized site reports complete", async () => {
    mocks.getSiteReportCompanies.mockResolvedValue([
      { id: 7, shortName: "GC7" },
    ]);
    const rows = Array.from({ length: 208 }, (_, index) => ({
      id: index + 1,
      projectId: 1,
      companyId: 7,
      type: "esq",
      status: "finalized",
      periodStart: asOf,
      periodEnd: asOf,
    }));
    const fake = fakeDatabase(new Map([[schema.leedSiteReports, rows]]));
    mocks.getDb.mockResolvedValue(fake.connection);
    mocks.enrichSiteReportList.mockImplementation(async reports =>
      reports.map((report: any) => ({
        ...report,
        insight: { assessed: 10, totalItems: 10, activeNC: 0, photos: 0 },
      }))
    );
    const result = await dashboardIntelligenceLoaders.siteReports({
      project: project(),
      user: admin,
      year: 2026,
      month: 11,
      asOf,
    });
    expect(result).toMatchObject({ total: 208, finalized: 208, draft: 0 });
    expect(result.reports).toHaveLength(208);
    expect(fake.operations[0].cap).toBe(DASHBOARD_SOURCE_LIMIT + 1);
  });
  it("adds bounded operational series from the same authorized query and preserves dates and units", async () => {
    const fake = fakeDatabase(
      new Map([
        [
          schema.operationReadings,
          [
            {
              metricCode: "pue",
              unit: "ratio",
              granularity: "diario",
              value: "1.2",
              measuredAt: asOf,
              isDemo: false,
            },
            {
              metricCode: "wue_reportado",
              unit: "L/kWh",
              granularity: "diario",
              value: "0.2",
              measuredAt: asOf,
              isDemo: true,
            },
          ],
        ],
      ])
    );
    mocks.getDb.mockResolvedValue(fake.connection);
    const result = await dashboardIntelligenceLoaders.operation({
      project: { ...project(1, '["dashboard","timeline","ficha","residuos","kpi","calendar","leed","operacao"]'), code: "SIN01" },
      user: admin,
      year: 2026,
      month: 11,
      asOf,
    });
    expect(fake.operations).toHaveLength(1);
    expect(result.series).toHaveLength(2);
    expect(result.series?.[0]).toMatchObject({
      code: "pue",
      unit: "ratio",
      granularity: "diario",
      totalPoints: 1,
      truncated: false,
      points: [{ date: asOf, value: 1.2, isDemo: false }],
    });
    expect(result.series?.[1].points[0].isDemo).toBe(true);
    expect(result.pueSeries).toEqual([
      { date: asOf, value: 1.2, isDemo: false },
    ]);
  });
});
