import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import type { User } from "../drizzle/schema";
import {
  getEnabledProjectModules,
  pmModuleForProjectModule,
} from "../shared/project-modules";
import type { TrpcContext } from "./_core/context";
import type { DashboardProject } from "./dashboard-intelligence-data";

const persistence = vi.hoisted(() => ({
  getDb: vi.fn(),
  getAllProjects: vi.fn(),
  getUserProjects: vi.fn(),
}));
// No parser, router, loader or aggregation is mocked. SQL never leaves this fake.
vi.mock("./db", () => persistence);
import {
  createDashboardIntelligenceRouter,
  type DashboardIntelligenceDependencies,
} from "./dashboard-intelligence-router";

const input = { projectId: 1, year: 2026, month: 11 };
const asOf = Date.UTC(2026, 10, 5);
const actor = (role: User["role"] = "dono_obra") =>
  ({
    id: 10,
    role,
    companyId: null,
    accountStatus: "active",
    totpEnabled: 1,
    mustChangePassword: 0,
  }) as User;
const project = (
  enabledModules: string | null = '["dashboard","leed"]',
  overrides: Partial<DashboardProject> = {}
): DashboardProject => ({
  id: 1,
  code: "SIN02",
  name: "Projeto de teste",
  active: 1,
  // Exercise legacy null rows despite the current non-null schema annotation.
  enabledModules: enabledModules as string,
  pmAccessModules: '["dashboard","documentacao"]',
  ...overrides,
});
const certification = {
  id: 7,
  projectId: 1,
  status: "active",
  leedSystem: "LEED v4.1 BD+C: Data Centers",
  targetLevel: "gold",
  updatedAt: new Date(asOf),
} as schema.LeedCertification;
const credit = (
  id: number,
  technicalStatus: string,
  sourceEvidenceUrl: string | null
) =>
  ({
    id,
    certificationId: certification.id,
    title: `Crédito ${id}`,
    category: "Sustainable Sites",
    creditType: "credit",
    availablePoints: 5,
    goldScenarioPoints: "3",
    selectedForTarget: true,
    technicalStatus,
    sourceEvidenceUrl,
  }) as schema.LeedCredit;

function fakeDatabase() {
  const rows = new Map<unknown, unknown[]>([
    [schema.leedCertifications, [certification]],
    [
      schema.leedCredits,
      [
        credit(1, "conform", "https://private.invalid/evidence"),
        credit(2, "under_review", "https://private.invalid/draft"),
        credit(3, "conform", null),
      ],
    ],
  ]);
  const queries: { table: unknown; sql: string; params: unknown[] }[] = [];
  const dialect = new MySqlDialect();
  const connection = {
    select() {
      let table: unknown;
      let condition: SQL | undefined;
      let cap: number | undefined;
      const query = {
        from(value: unknown) {
          table = value;
          return query;
        },
        where(value?: SQL) {
          condition = value;
          return query;
        },
        innerJoin() {
          return query;
        },
        leftJoin() {
          return query;
        },
        orderBy() {
          return query;
        },
        limit(value: number) {
          cap = value;
          return query;
        },
        then(resolve: (result: unknown[]) => unknown) {
          const compiled = condition
            ? dialect.sqlToQuery(condition)
            : { sql: "", params: [] };
          queries.push({ table, sql: compiled.sql, params: compiled.params });
          return Promise.resolve(
            resolve((rows.get(table) ?? []).slice(0, cap))
          );
        },
      };
      return query;
    },
  };
  return { connection, queries, rows };
}

function harness(
  projects: DashboardProject[] = [project()],
  allowedProjectIds = [1]
) {
  const database = fakeDatabase();
  persistence.getDb.mockResolvedValue(database.connection);
  persistence.getAllProjects.mockResolvedValue(projects);
  persistence.getUserProjects.mockResolvedValue([]);
  const deps: DashboardIntelligenceDependencies = {
    assertProjectAccess: vi.fn(async (_user, id) => {
      const found = projects.find(item => item.id === id);
      if (!found || !allowedProjectIds.includes(id))
        throw new TRPCError({ code: "FORBIDDEN" });
      return found;
    }),
    assertProjectModuleAccess: vi.fn(async (user, id, module) => {
      const found = projects.find(item => item.id === id)!;
      if (!getEnabledProjectModules(found).includes(module))
        throw new TRPCError({ code: "FORBIDDEN" });
      if (
        user.role === "pm" &&
        !JSON.parse(found.pmAccessModules ?? "[]").includes(
          pmModuleForProjectModule(module)
        )
      )
        throw new TRPCError({ code: "FORBIDDEN" });
    }),
    assertProjectFeatureAccess: vi.fn(async (user, id, module) => {
      await deps.assertProjectModuleAccess(user, id, module);
    }),
    now: () => asOf,
  };
  const caller = (user: User | null = actor()) =>
    createDashboardIntelligenceRouter(deps).createCaller({
      user,
      req: { protocol: "https", headers: {} },
      res: {},
    } as TrpcContext);
  return { ...database, deps, caller };
}
const moduleSources = [
  "phases",
  "weekly",
  "monthly",
  "kpi",
  "waste",
  "leed",
  "siteReports",
  "operation",
  "certifications",
  "calendar",
] as const;

beforeEach(() => {
  vi.resetAllMocks();
  persistence.getDb.mockImplementation(() => {
    throw new Error(
      "Live database access is forbidden in this regression suite"
    );
  });
});

describe("dashboard project module regression", () => {
  it.each([
    "{",
    "null",
    "{}",
    '"dashboard"',
    '["dashboard",7]',
    '["dashboard",null]',
    '["dashboard",{}]',
    "true",
    "   ",
  ])("never opens modules for malformed config %s", async raw => {
    const h = harness([project(raw)]);
    await expect(h.caller().workspace(input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(actor(), 1);
    expect(h.queries).toEqual([]);
    expect(persistence.getDb).not.toHaveBeenCalled();

    // Defense in depth: even a permissive injected authorizer cannot make the
    // router's source decoder fall back to legacy defaults for malformed JSON.
    vi.mocked(h.deps.assertProjectModuleAccess).mockResolvedValue(undefined);
    const result = (await h.caller().workspace(input)).projects[0];
    expect(JSON.parse(result.enabledModules)).toEqual([]);
    for (const name of moduleSources)
      expect(result[name]).toEqual({ state: "disabled", data: null });
    expect(h.queries).toEqual([]);
  });

  it.each(["[]", '["unknown"]', '["dashboard","unknown"]'])(
    "unknown or omitted modules never become implicit defaults: %s",
    async raw => {
      const h = harness([project(raw)]);
      vi.mocked(h.deps.assertProjectModuleAccess).mockResolvedValue(undefined);
      const result = (await h.caller().workspace(input)).projects[0];
      expect(JSON.parse(result.enabledModules)).toEqual(
        raw.includes('"dashboard"') ? ["dashboard"] : []
      );
      for (const name of moduleSources)
        expect(result[name]?.state).toBe("disabled");
      expect(h.queries).toEqual([]);
    }
  );

  it("preserves known standards/documentacao/forecast/map without opening other modules", async () => {
    const enabled = [
      "dashboard",
      "standards",
      "documentacao",
      "forecast",
      "map",
    ];
    const h = harness([project(JSON.stringify(enabled))]);
    const result = (await h.caller().workspace(input)).projects[0];
    expect(JSON.parse(result.enabledModules)).toEqual(enabled);
    for (const name of moduleSources)
      expect(result[name]?.state).toBe("disabled");
    expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalled();
    expect(h.queries).toEqual([]);
  });

  it("does not query explicitly disabled LEED even when ficha is enabled", async () => {
    const h = harness([project('["dashboard","ficha","documentacao"]')]);
    const result = (await h.caller().workspace(input)).projects[0];
    expect(result.leed).toEqual({ state: "disabled", data: null });
    expect(result.weekly.state).toBe("ready");
    expect(result.monthly.state).toBe("ready");
    expect(result.siteReports.state).toBe("ready");
    expect(
      h.queries.some(query => query.table === schema.weeklySubmissions)
    ).toBe(true);
    expect(
      h.queries.some(query => query.table === schema.leedCertifications)
    ).toBe(false);
    expect(h.queries.some(query => query.table === schema.leedCredits)).toBe(
      false
    );
    expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalledWith(
      actor(),
      1,
      "leed"
    );
  });

  it.each(["admin", "dono_obra", "pm", "lap", "client"] as const)(
    "%s reads an explicit LEED scorecard without ficha or a documentary module dependency",
    async role => {
      const h = harness();
      const user = actor(role);
      const result = (await h.caller(user).workspace(input)).projects[0];
      expect(result.leed).toMatchObject({
        state: "ready",
        data: {
          certificationId: 7,
          version: certification.leedSystem,
          plannedPoints: 9,
          confirmedPoints: 3,
          maxPoints: 110,
          areas: [
            { key: "Sustainable Sites", planned: 9, confirmed: 3, max: 10 },
          ],
        },
      });
      expect(result.weekly.state).toBe("disabled");
      expect(result.monthly.state).toBe("disabled");
      expect(result.siteReports.state).toBe("disabled");
      expect(h.deps.assertProjectModuleAccess).toHaveBeenCalledWith(
        user,
        1,
        "leed"
      );
      expect(h.deps.assertProjectFeatureAccess).toHaveBeenCalledWith(
        user,
        1,
        "leed"
      );
      expect(h.deps.assertProjectFeatureAccess).not.toHaveBeenCalledWith(
        user,
        1,
        "documentacao"
      );
      const certQuery = h.queries.find(
        query => query.table === schema.leedCertifications
      )!;
      expect(certQuery.sql).toContain("projectId");
      expect(certQuery.params).toEqual([1, "archived"]);
      const creditsQuery = h.queries.find(
        query => query.table === schema.leedCredits
      )!;
      expect(creditsQuery.sql).toContain("certificationId");
      expect(creditsQuery.params).toEqual([7]);
      expect(JSON.stringify(result.leed)).not.toContain("private.invalid");
    }
  );

  it.each(["module", "feature", "missing-feature-hook"] as const)(
    "does not query LEED when PM is denied by %s",
    async gate => {
      const h = harness();
      if (gate === "module")
        vi.mocked(h.deps.assertProjectModuleAccess).mockImplementation(
          async (_user, _id, module) => {
            if (module === "leed") throw new TRPCError({ code: "FORBIDDEN" });
          }
        );
      else if (gate === "feature")
        vi.mocked(h.deps.assertProjectFeatureAccess!).mockRejectedValue(
          new TRPCError({ code: "FORBIDDEN" })
        );
      else delete h.deps.assertProjectFeatureAccess;
      const result = (await h.caller(actor("pm")).workspace(input)).projects[0];
      expect(result.leed).toEqual({ state: "restricted", data: null });
      expect(h.queries).toEqual([]);
    }
  );

  it("keeps PM LEED subordinate to documentary ACL, not ficha ACL", async () => {
    const h = harness([
      project('["dashboard","leed"]', {
        pmAccessModules: '["dashboard","ficha"]',
      }),
    ]);
    const result = (await h.caller(actor("pm")).workspace(input)).projects[0];
    expect(result.leed.state).toBe("restricted");
    expect(h.queries).toEqual([]);
  });

  it("keeps the feature denial for Admin and DO too", async () => {
    const h = harness();
    vi.mocked(h.deps.assertProjectFeatureAccess!).mockRejectedValue(
      new TRPCError({ code: "FORBIDDEN" })
    );
    for (const role of ["admin", "dono_obra"] as const) {
      const result = (await h.caller(actor(role)).workspace(input)).projects[0];
      expect(result.leed.state).toBe("restricted");
    }
    expect(
      h.queries.some(query => query.table === schema.leedCertifications)
    ).toBe(false);
  });

  it.each([null, ""])(
    "retains construction defaults only for missing legacy config %s",
    async raw => {
      const h = harness([project(raw)]);
      const result = (await h.caller().workspace(input)).projects[0];
      expect(result.leed.state).toBe("ready");
      expect(JSON.parse(result.enabledModules)).toContain("standards");
      expect(JSON.parse(result.enabledModules)).not.toContain("operacao");
    }
  );

  it.each([
    null,
    '["dashboard","ficha","forecast","leed","standards","operacao"]',
  ])(
    "uses SIN01 context and never reads construction LEED for config %s",
    async raw => {
      const h = harness([project(raw, { code: "SIN01" })]);
      h.rows.set(schema.projects, [{ code: "SIN01", active: 1 }]);
      const result = (await h.caller().workspace(input)).projects[0];
      const enabled = JSON.parse(result.enabledModules);
      expect(enabled).toContain("standards");
      expect(enabled).not.toContain("ficha");
      expect(enabled).not.toContain("forecast");
      expect(enabled).not.toContain("leed");
      expect(result.leed.state).toBe("disabled");
      expect(result.weekly.state).toBe("disabled");
      expect(result.operation.state).toBe("ready");
      expect(
        h.queries.some(query => query.table === schema.leedCertifications)
      ).toBe(false);
    }
  );
});

describe("dashboard navigation roles do not widen project or portfolio scope", () => {
  it.each([
    "admin",
    "dono_obra",
    "pm",
    "observador",
    "lap",
    "client",
    "op",
  ] as const)(
    "allows %s only after the selected project/dashboard authorization",
    async role => {
      const h = harness([project('["dashboard"]')]);
      const user = actor(role);
      const result = await h.caller(user).workspace(input);
      expect(result.scope).toBe("project");
      expect(result.projects.map(item => item.id)).toEqual([1]);
      expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(user, 1);
      expect(h.deps.assertProjectModuleAccess).toHaveBeenCalledWith(
        user,
        1,
        "dashboard"
      );
      expect(result.corporate).toEqual({ state: "disabled", data: null });
    }
  );

  it.each(["pm", "observador", "lap", "client", "op"] as const)(
    "forbids portfolio and out-of-scope projects for %s without reading persistence",
    async role => {
      const h = harness([
        project(),
        project(undefined, { id: 2, code: "SIN03" }),
      ]);
      const user = actor(role);
      await expect(
        h.caller(user).workspace({ ...input, projectId: null })
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(h.deps.assertProjectAccess).not.toHaveBeenCalled();
      expect(persistence.getAllProjects).not.toHaveBeenCalled();
      await expect(
        h.caller(user).workspace({ ...input, projectId: 2 })
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(user, 2);
      expect(h.deps.assertProjectModuleAccess).not.toHaveBeenCalled();
      expect(persistence.getDb).not.toHaveBeenCalled();
      expect(h.queries).toEqual([]);
    }
  );

  it.each(["admin", "dono_obra"] as const)(
    "still authorizes every candidate individually in %s portfolio",
    async role => {
      const h = harness([
        project(),
        project(undefined, { id: 2, code: "SIN03" }),
      ]);
      const user = actor(role);
      const result = await h
        .caller(user)
        .workspace({ ...input, projectId: null });
      expect(result.scope).toBe("portfolio");
      expect(result.projects.map(item => item.id)).toEqual([1]);
      expect(result.totalAccessibleProjects).toBe(1);
      expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(user, 1);
      expect(h.deps.assertProjectAccess).toHaveBeenCalledWith(user, 2);
      expect(h.deps.assertProjectModuleAccess).not.toHaveBeenCalledWith(
        user,
        2,
        expect.anything()
      );
      const certQueries = h.queries.filter(
        query => query.table === schema.leedCertifications
      );
      expect(certQueries).toHaveLength(1);
      expect(certQueries[0].params).toEqual([1, "archived"]);
    }
  );

  it.each(["ee", "ee_partner", "raa", "rap", "user"] as const)(
    "does not grant Dashboard reads to %s",
    async role => {
      const h = harness();
      await expect(
        h.caller(actor(role)).workspace(input)
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(h.deps.assertProjectAccess).not.toHaveBeenCalled();
      expect(persistence.getDb).not.toHaveBeenCalled();
    }
  );

  it("keeps Observador weekly-only and denies SIN01", async () => {
    const h = harness([project('["dashboard","ficha","leed"]')]);
    const result = (await h.caller(actor("observador")).workspace(input))
      .projects[0];
    expect(result.weekly.state).toBe("ready");
    expect(result.leed.state).toBe("restricted");
    expect(result.monthly.state).toBe("restricted");
    expect(result.reporting.state).toBe("restricted");
    expect(
      h.queries.some(query => query.table === schema.leedCertifications)
    ).toBe(false);
    const operation = harness([
      project('["dashboard","operacao"]', { code: "SIN01" }),
    ]);
    await expect(
      operation.caller(actor("observador")).workspace(input)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(operation.queries).toEqual([]);
  });

  it("does not expose SIN01 documentary certifications or admin reporting to newly admitted roles", async () => {
    const h = harness([
      project('["dashboard","operacao","documentacao"]', { code: "SIN01" }),
    ]);
    for (const role of ["lap", "client", "op"] as const) {
      const result = (await h.caller(actor(role)).workspace(input)).projects[0];
      expect(result.certifications?.state).toBe("restricted");
      expect(result.reporting.state).toBe("restricted");
    }
    expect(
      h.queries.some(
        query => query.table === schema.sin01CertificationWorkspaces
      )
    ).toBe(false);
    expect(
      h.queries.some(query => query.table === schema.reportingRequirements)
    ).toBe(false);
  });

  it("requires authentication before project authorization", async () => {
    const h = harness();
    await expect(h.caller(null).workspace(input)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(h.deps.assertProjectAccess).not.toHaveBeenCalled();
    expect(persistence.getDb).not.toHaveBeenCalled();
  });
});
