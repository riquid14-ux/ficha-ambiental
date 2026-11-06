import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { User } from "../drizzle/schema";
import {
  emptySin01State,
  emptySin01Month,
  sin01LeedPoints,
  type Sin01Workspace,
  type Sin01Generator,
  type Sin01Fuel,
} from "../shared/sin01-certifications";

const mocks = vi.hoisted(() => ({
  readSin01Workspace: vi.fn(),
  getDb: vi.fn(),
}));
vi.mock("./sin01-certifications-data", () => ({
  readSin01Workspace: mocks.readSin01Workspace,
}));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
import {
  buildDashboardCertificationSummary,
  DASHBOARD_CERTIFICATION_MAX_BYTES,
} from "./dashboard-certification-summary";
import {
  dashboardIntelligenceLoaders,
  type DashboardIntelligenceLoaders,
  type DashboardProject,
} from "./dashboard-intelligence-data";
import {
  createDashboardIntelligenceService,
  type DashboardIntelligenceDependencies,
} from "./dashboard-intelligence-router";

const asOf = Date.UTC(2026, 10, 6);
const input = { projectId: 1, year: 2026, month: 11 };
const actor = (role: User["role"] = "admin") =>
  ({ id: 10, role, accountStatus: "active" }) as User;
function workspace(): Sin01Workspace {
  return {
    projectId: 1,
    projectCode: "SIN01",
    year: 2026,
    revision: 3,
    updatedAt: asOf,
    updatedBy: "PRIVATE OWNER",
    canEdit: false,
    state: emptySin01State(),
  };
}
function measuredWorkspace() {
  const value = workspace();
  value.state.months[0] = {
    ...emptySin01Month(1),
    totalKwh: 1250,
    itKwh: 1000,
    waterM3: 0.2,
  };
  return value;
}
const project = (
  overrides: Partial<DashboardProject> = {}
): DashboardProject => ({
  id: 1,
  code: "SIN01",
  name: "Operação",
  active: 1,
  enabledModules: '["dashboard","operacao"]',
  ...overrides,
});
const generator = (
  overrides: Partial<Sin01Generator> = {}
): Sin01Generator => ({
  id: "generator-private",
  name: "PRIVATE NAME",
  model: "",
  electricKw: null,
  thermalKw: null,
  efficiency: null,
  exclusivelyBiomass: false,
  lastReadingDate: "",
  testHours: null,
  emergencyHours: null,
  remainingTests: null,
  testDurationHours: null,
  litresPerHour: null,
  pessimisticEmergencyHours: null,
  note: "PRIVATE NOTE",
  ...overrides,
});
const fuel = (overrides: Partial<Sin01Fuel> = {}): Sin01Fuel => ({
  id: "batch-private",
  generatorId: "generator-private",
  date: "2026-01-01",
  fuel: "diesel",
  litres: 100,
  factorKgCo2PerLitre: null,
  zeroRatedConfirmed: false,
  proofEvidenceId: "",
  note: "PRIVATE NOTE",
  ...overrides,
});
function harness(projects = [project()]) {
  const sourceNames = [
    "phases",
    "weekly",
    "monthly",
    "kpi",
    "waste",
    "leed",
    "siteReports",
    "operation",
    "reporting",
    "calendar",
  ] as const;
  const loaders: Partial<DashboardIntelligenceLoaders> = Object.fromEntries(
    sourceNames.map(name => [name, vi.fn(async () => null)])
  );
  // Only the new production adapter runs; all other sources are inert test seams.
  loaders.certifications = vi.fn(dashboardIntelligenceLoaders.certifications);
  loaders.listProjects = vi.fn(async () => projects);
  loaders.pmModules = vi.fn(async () => null);
  loaders.corporate = vi.fn(async () => ({
    iso: [],
    calendar: { events: [] },
  }));
  const deps: DashboardIntelligenceDependencies = {
    assertProjectAccess: vi.fn(async (_user, id) => {
      const found = projects.find(item => item.id === id);
      if (!found) throw new TRPCError({ code: "FORBIDDEN" });
      return found;
    }),
    assertProjectModuleAccess: vi.fn(async () => undefined),
    assertProjectFeatureAccess: vi.fn(async () => undefined),
    loaders,
    now: () => asOf,
  };
  return {
    deps,
    loaders,
    service: () => createDashboardIntelligenceService(deps),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.readSin01Workspace.mockResolvedValue(workspace());
  mocks.getDb.mockImplementation(() => {
    throw new Error("Real SQL is forbidden in this test");
  });
});

describe("SIN01 Dashboard certification transformation", () => {
  it("does not promote an absent/default or notes-only draft to ready", () => {
    const value = workspace();
    value.revision = 0;
    value.updatedAt = null;
    expect(buildDashboardCertificationSummary(value)).toBeNull();
    value.revision = 9;
    value.updatedAt = asOf;
    value.state.installation.note =
      "PRIVATE NOTE https://private.invalid/document";
    value.state.months[0].note = "PRIVATE MONTH NOTE";
    value.state.checks[0].note = "PRIVATE CHECK NOTE";
    value.state.checks[0].owner = "PRIVATE OWNER";
    expect(buildDashboardCertificationSummary(value)).toBeNull();
  });

  it("uses annual weighted matched pairs with separate PUE/WUE coverage, not arithmetic averages", () => {
    const value = workspace();
    value.state.months = [
      {
        ...emptySin01Month(2),
        totalKwh: 1200,
        itKwh: 1000,
        waterM3: 0.1,
        renewableKwh: 600,
        reusedHeatKwh: 120,
      },
      {
        ...emptySin01Month(1),
        totalKwh: 100,
        itKwh: 100,
        waterM3: 1,
        renewableKwh: 50,
        reusedHeatKwh: 10,
      },
      { ...emptySin01Month(3), totalKwh: 99999, waterM3: 1000 },
      { ...emptySin01Month(4), itKwh: 50, waterM3: 0 },
    ];
    const result = buildDashboardCertificationSummary(value)!;
    expect(result.pue.value).toBeCloseTo(1300 / 1100);
    expect(result.pue.coverageMonths).toBe(2);
    expect(result.wue.value).toBeCloseTo((1.1 * 1000) / 1150);
    expect(result.wue.coverageMonths).toBe(3);
    expect(result.renewableFraction).toBeCloseTo(650 / 1300);
    expect(result.reusedHeatFraction).toBeCloseTo(130 / 1300);
    expect(result.months.map(row => row.month)).toEqual([1, 2, 3, 4]);
    expect(result.months[2]).toEqual({
      month: 3,
      pue: null,
      wue: null,
      totalKwh: 99999,
      itKwh: null,
      waterM3: 1000,
    });
    expect(result.months[3].wue).toBe(0);
    expect(value.state.months[0].month).toBe(2); // No mutation of form state.
  });

  it("uses indicative guide thresholds and null next threshold/gap for A", () => {
    const value = measuredWorkspace();
    let result = buildDashboardCertificationSummary(value)!;
    expect(result.pue).toMatchObject({
      value: 1.25,
      coverageMonths: 1,
      guideClass: "B",
      nextThreshold: 1.15,
    });
    expect(result.pue.gap).toBeCloseTo(1.25 - 1.15);
    expect(result.wue).toMatchObject({
      value: 0.2,
      coverageMonths: 1,
      guideClass: "B",
      nextThreshold: 0.1,
    });
    value.state.months[0].totalKwh = 1000;
    value.state.months[0].waterM3 = 0;
    result = buildDashboardCertificationSummary(value)!;
    expect(result.pue).toMatchObject({
      guideClass: "A",
      nextThreshold: null,
      gap: null,
    });
    expect(result.wue).toMatchObject({
      value: 0,
      guideClass: "A",
      nextThreshold: null,
      gap: null,
    });
  });

  it("preserves null metrics when incomplete or inconsistent rather than inventing zero ratios", () => {
    const value = workspace();
    value.state.months[0].totalKwh = 1;
    let result = buildDashboardCertificationSummary(value)!;
    expect(result.pue).toEqual({
      value: null,
      coverageMonths: 0,
      guideClass: null,
      nextThreshold: null,
      gap: null,
    });
    expect(result.wue.value).toBeNull();
    expect(result.renewableFraction).toBeNull();
    expect(result.reusedHeatFraction).toBeNull();
    expect(result.months[0].itKwh).toBeNull();
    expect(result.leed.points).toBeNull();
    expect(result.cele.thermalKw).toBeNull();
    expect(result.cele.emissionsTonnes).toBeNull();
    value.state.months[0].itKwh = 2;
    result = buildDashboardCertificationSummary(value)!;
    expect(result.pue.value).toBeNull();
    expect(result.pue.coverageMonths).toBe(0);
    value.state.months[0].itKwh = 0;
    expect(buildDashboardCertificationSummary(value)!.months[0].pue).toBeNull();
  });

  it("keeps incomplete LEED totals and v5 unknown, exposing only controlled score source", () => {
    const value = workspace();
    value.state.leedScores.energy = 33;
    value.state.installation.leedScoreSource = "arc";
    expect(buildDashboardCertificationSummary(value)!.leed).toEqual({
      points: 33,
      target: 60,
      gap: 27,
      level: null,
      complete: false,
      source: "arc",
    });
    for (const category of sin01LeedPoints)
      value.state.leedScores[category.id] = category.max;
    expect(buildDashboardCertificationSummary(value)!.leed).toMatchObject({
      points: 100,
      gap: 0,
      level: "Platinum",
      complete: true,
    });
    value.state.installation.leedVersion = "v5";
    expect(buildDashboardCertificationSummary(value)!.leed).toEqual({
      points: null,
      target: 60,
      gap: null,
      level: null,
      complete: false,
      source: "arc",
    });
  });

  it("maps CELE unknownThermalUnits, keeps unquantified emissions null and counts evidence/checks only", () => {
    const value = workspace();
    value.state.generators = [
      generator({ thermalKw: 25000 }),
      generator({ id: "unknown" }),
    ];
    value.state.fuelBatches = [fuel()];
    value.state.evidence = [
      {
        id: "proof-private",
        title: "PRIVATE TITLE",
        fileKey: "https://private.invalid/document",
        filename: "PRIVATE.pdf",
        mimeType: "application/pdf",
        createdAt: asOf,
        createdBy: 10,
      },
    ];
    value.state.checks[0].status = "validated";
    value.state.checks[0].evidenceIds = ["proof-private"];
    value.state.checks[1].status = "review";
    let result = buildDashboardCertificationSummary(value)!;
    expect(result.cele).toEqual({
      thermalKw: null,
      emissionsTonnes: null,
      unknownUnits: 1,
      unquantifiedLitres: 100,
    });
    expect(result.evidenceCount).toBe(1);
    expect(result.checks).toEqual({
      total: value.state.checks.length,
      validated: 1,
      pending: value.state.checks.length - 1,
    });
    value.state.generators.pop();
    value.state.fuelBatches[0].factorKgCo2PerLitre = 2.68;
    result = buildDashboardCertificationSummary(value)!;
    expect(result.cele.thermalKw).toBe(25000);
    expect(result.cele.emissionsTonnes).toBeCloseTo((100 * 2.68) / 1000);
    value.state.fuelBatches[0] = fuel({
      fuel: "hvo",
      zeroRatedConfirmed: true,
      proofEvidenceId: "proof-private",
    });
    expect(
      buildDashboardCertificationSummary(value)!.cele.emissionsTonnes
    ).toBe(0);
  });

  it("projects only allowlisted summary fields, with at most twelve months and no notes, private metadata or demo flags", () => {
    const value = measuredWorkspace();
    value.state.installation.note = "PRIVATE NOTE https://private.invalid";
    value.state.installation.arcProjectId = "PRIVATE ARC ID";
    value.state.months[0].note = "PRIVATE MONTH NOTE";
    value.state.checks[0].note = "PRIVATE CHECK NOTE";
    value.state.checks[0].owner = "PRIVATE OWNER";
    value.state.evidence = [
      {
        id: "private-document-id",
        title: "PRIVATE TITLE",
        fileKey: "private-file-key",
        filename: "PRIVATE.pdf",
        mimeType: "application/pdf",
        createdAt: asOf,
        createdBy: 10,
      },
    ];
    const result = buildDashboardCertificationSummary(value)!;
    expect(Object.keys(result).sort()).toEqual(
      [
        "year",
        "revision",
        "updatedAt",
        "pue",
        "wue",
        "renewableFraction",
        "reusedHeatFraction",
        "months",
        "leed",
        "cele",
        "evidenceCount",
        "checks",
      ].sort()
    );
    expect(result).toMatchObject({ year: 2026, revision: 3, updatedAt: asOf });
    expect(result.months).toHaveLength(12);
    const payload = JSON.stringify(result);
    expect(payload).not.toMatch(
      /PRIVATE|private-|https?:|fileKey|filename|mimeType|evidenceIds|updatedBy|canEdit|isDemo|hasDemo|"state"|"note"/
    );
    expect(Buffer.byteLength(payload, "utf8")).toBeLessThan(
      DASHBOARD_CERTIFICATION_MAX_BYTES
    );
  });

  it("rejects overflowing or duplicate monthly records instead of silently truncating annual pairs", () => {
    const value = measuredWorkspace();
    value.state.months.push(emptySin01Month(1));
    expect(() => buildDashboardCertificationSummary(value)).toThrowError(
      expect.objectContaining({ code: "PAYLOAD_TOO_LARGE" })
    );
    value.state.months = [emptySin01Month(1), emptySin01Month(1)];
    expect(() => buildDashboardCertificationSummary(value)).toThrow(
      "Invalid certification months"
    );
    value.state.months = [emptySin01Month(13)];
    expect(() => buildDashboardCertificationSummary(value)).toThrow(
      "Invalid certification months"
    );
  });
});

describe("SIN01 Dashboard certification authorization and reader", () => {
  it.each(["admin", "dono_obra", "pm"] as const)(
    "awaits operation and documentacao access before the read-only SIN01 reader for %s",
    async role => {
      const h = harness();
      const calls: string[] = [];
      vi.mocked(h.deps.assertProjectModuleAccess).mockImplementation(
        async (_u, _p, module) => {
          calls.push(module);
        }
      );
      vi.mocked(h.deps.assertProjectFeatureAccess!).mockImplementation(
        async () => {
          await Promise.resolve();
          calls.push("documentacao");
        }
      );
      mocks.readSin01Workspace.mockImplementation(async () => {
        calls.push("read");
        return measuredWorkspace();
      });
      const result = await h.service().workspace(actor(role), input);
      expect(result.projects[0].certifications?.state).toBe("ready");
      expect(mocks.readSin01Workspace).toHaveBeenCalledTimes(1);
      expect(mocks.readSin01Workspace).toHaveBeenCalledWith(
        { projectId: 1, year: 2026 },
        false
      );
      expect(h.deps.assertProjectFeatureAccess).toHaveBeenCalledWith(
        actor(role),
        1,
        "documentacao"
      );
      expect(calls.indexOf("operacao")).toBeLessThan(
        calls.indexOf("documentacao")
      );
      expect(calls.indexOf("documentacao")).toBeLessThan(calls.indexOf("read"));
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );

  it.each(["SIN02", "SIN03", "BUILDING", "sin01", " SIN01 "])(
    "never calls the SIN01 source for project %s",
    async code => {
      const h = harness([project({ code })]);
      const result = await h.service().workspace(actor(), input);
      expect(result.projects[0].certifications).toEqual({
        state: "disabled",
        data: null,
      });
      expect(h.loaders.certifications).not.toHaveBeenCalled();
      expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
      expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalled();
    }
  );

  it.each([0, undefined])(
    "requires explicitly active SIN01 (active=%s) before any source read",
    async active => {
      const h = harness([project({ active })]);
      const result = await h.service().workspace(actor(), input);
      expect(result.projects[0].certifications).toEqual({
        state: "disabled",
        data: null,
      });
      expect(h.loaders.certifications).not.toHaveBeenCalled();
      expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    }
  );

  it("returns disabled when operation is not enabled without calling documentacao or SIN01", async () => {
    const h = harness([project({ enabledModules: '["dashboard"]' })]);
    const result = await h.service().workspace(actor(), input);
    expect(result.projects[0].certifications).toEqual({
      state: "disabled",
      data: null,
    });
    expect(h.loaders.certifications).not.toHaveBeenCalled();
    expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalled();
    expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
  });

  it.each(["operacao", "documentacao"] as const)(
    "never calls SIN01 for PM denied %s",
    async gate => {
      const h = harness();
      if (gate === "operacao")
        vi.mocked(h.deps.assertProjectModuleAccess).mockImplementation(
          async (_u, _p, module) => {
            if (module === gate) throw new TRPCError({ code: "FORBIDDEN" });
          }
        );
      else
        vi.mocked(h.deps.assertProjectFeatureAccess!).mockRejectedValue(
          new TRPCError({ code: "FORBIDDEN" })
        );
      const result = await h.service().workspace(actor("pm"), input);
      expect(result.projects[0].certifications).toEqual({
        state: "restricted",
        data: null,
      });
      expect(h.loaders.certifications).not.toHaveBeenCalled();
      expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    }
  );

  it("keeps PM restricted without the existing documentacao hook", async () => {
    const h = harness();
    delete h.deps.assertProjectFeatureAccess;
    const result = await h.service().workspace(actor("pm"), input);
    expect(result.projects[0].certifications).toEqual({
      state: "restricted",
      data: null,
    });
    expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
  });

  it.each(["admin", "dono_obra"] as const)(
    "applies the existing document gate to %s too",
    async role => {
      const h = harness();
      vi.mocked(h.deps.assertProjectFeatureAccess!).mockRejectedValue(
        new TRPCError({ code: "FORBIDDEN" })
      );
      const result = await h.service().workspace(actor(role), input);
      expect(result.projects[0].certifications?.state).toBe("restricted");
      expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    }
  );

  it.each(["observador", "raa", "ee", "user"] as const)(
    "does not expand Dashboard SIN01 read access to %s",
    async role => {
      const h = harness();
      await expect(
        h.service().workspace(actor(role), input)
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(h.loaders.certifications).not.toHaveBeenCalled();
      expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    }
  );

  it("does not call sources for denied project/dashboard, including a portfolio project", async () => {
    const h = harness([project(), project({ id: 2, code: "SIN02" })]);
    vi.mocked(h.deps.assertProjectAccess).mockImplementation(async (_u, id) => {
      if (id === 1) throw new TRPCError({ code: "FORBIDDEN" });
      return project({ id: 2, code: "SIN02" });
    });
    await expect(h.service().workspace(actor(), input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const portfolio = await h
      .service()
      .workspace(actor(), { ...input, projectId: null });
    expect(portfolio.projects.map(row => row.id)).toEqual([2]);
    expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    const blocked = harness();
    vi.mocked(blocked.deps.assertProjectModuleAccess).mockRejectedValue(
      new TRPCError({ code: "FORBIDDEN" })
    );
    await expect(
      blocked.service().workspace(actor(), input)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
  });

  it("returns empty for notes-only state and keeps operation demo telemetry independent", async () => {
    const h = harness();
    const draft = workspace();
    draft.state.installation.note = "Note without readings";
    mocks.readSin01Workspace.mockResolvedValue(draft);
    vi.mocked(h.loaders.operation!).mockResolvedValue({
      metrics: [],
      pueSeries: [],
      hasDemo: true,
      coverage: null,
    });
    const result = await h.service().workspace(actor(), input);
    expect(result.projects[0].certifications).toEqual({
      state: "empty",
      data: null,
    });
    expect(result.projects[0].operation.data?.hasDemo).toBe(true);
    mocks.readSin01Workspace.mockResolvedValue(measuredWorkspace());
    const measured = await h.service().workspace(actor(), input);
    expect(measured.projects[0].certifications?.data?.pue.value).toBe(1.25);
    expect(measured.projects[0].certifications?.data).not.toHaveProperty(
      "isDemo"
    );
    expect(measured.projects[0].certifications?.data).not.toHaveProperty(
      "hasDemo"
    );
  });

  it.each([
    ["FORBIDDEN", "restricted"],
    ["SERVICE_UNAVAILABLE", "unavailable"],
    ["PAYLOAD_TOO_LARGE", "limited"],
  ] as const)(
    "maps %s to %s without returning error text or draft zeros",
    async (code, state) => {
      const h = harness();
      mocks.readSin01Workspace.mockRejectedValue(
        new TRPCError({ code, message: "https://private.invalid/document" })
      );
      const result = await h.service().workspace(actor(), input);
      expect(result.projects[0].certifications).toEqual({ state, data: null });
      expect(JSON.stringify(result)).not.toContain("private.invalid");
    }
  );

  it("defends the adapter against direct wrong project/role calls and mismatched workspace scope", async () => {
    const context = {
      project: project(),
      user: actor(),
      year: 2026,
      month: 11,
      asOf,
    };
    for (const invalid of [
      { ...context, project: project({ code: "SIN02" }) },
      { ...context, project: project({ active: 0 }) },
      { ...context, user: actor("observador") },
    ])
      await expect(
        dashboardIntelligenceLoaders.certifications(invalid)
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.readSin01Workspace).not.toHaveBeenCalled();
    mocks.readSin01Workspace.mockResolvedValue({
      ...measuredWorkspace(),
      year: 2025,
    });
    await expect(
      dashboardIntelligenceLoaders.certifications(context)
    ).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
