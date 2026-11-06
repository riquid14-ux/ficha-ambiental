import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { User } from "../drizzle/schema";
import type {
  DashboardIntelligenceInput,
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
  DashboardSource,
} from "../shared/dashboard-intelligence";
import { protectedProcedure, router } from "./_core/trpc";
import {
  DASHBOARD_PROJECT_PAGE_SIZE,
  DashboardSourceLimited,
  dashboardIntelligenceLoaders,
  dashboardText,
  type DashboardIntelligenceLoaders,
  type DashboardLoadContext,
  type DashboardProject,
} from "./dashboard-intelligence-data";

type DashboardModule =
  | "dashboard"
  | "calendar"
  | "timeline"
  | "ficha"
  | "residuos"
  | "kpi"
  | "operacao";
export interface DashboardIntelligenceDependencies {
  assertProjectAccess: (user: User, projectId: number) => Promise<any>;
  assertProjectModuleAccess: (
    user: User,
    projectId: number,
    module: DashboardModule
  ) => Promise<any>;
  /** Reuse documentacao permissions. Without this hook, PM document sources stay restricted. */
  assertProjectFeatureAccess?: (
    user: User,
    projectId: number,
    module: "documentacao"
  ) => Promise<any>;
  /** Optional existing prefiltered ID list; every project is still individually authorized. */
  getAccessibleProjectIds?: (user: User) => Promise<number[]>;
  /** Test seam: production uses the bounded database readers by default. */
  loaders?: Partial<DashboardIntelligenceLoaders>;
  now?: () => number;
}
const DEFAULT_MODULES: DashboardModule[] = [
  "dashboard",
  "calendar",
  "timeline",
  "ficha",
  "residuos",
  "kpi",
  "operacao",
];
function modules(project: DashboardProject): DashboardModule[] {
  // Same legacy compatibility rules as the existing project-module authorizer.
  try {
    if (typeof project.enabledModules === "string") {
      const parsed = JSON.parse(project.enabledModules);
      if (
        Array.isArray(parsed) &&
        parsed.every(item => DEFAULT_MODULES.includes(item))
      )
        return parsed;
    }
  } catch {
    /* Existing legacy projects retain defaults until configured. */
  }
  return DEFAULT_MODULES;
}
function source<T>(
  state: DashboardSource<T>["state"],
  data: T | null = null
): DashboardSource<T> {
  return { state, data };
}
export const dashboardIntelligenceInput = z.strictObject({
  projectId: z.number().int().positive().max(2147483647).nullable(),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  projectCursor: z.number().int().nonnegative().max(2147483647).optional(),
});
function denied(error: unknown) {
  return (
    error instanceof TRPCError &&
    ["FORBIDDEN", "NOT_FOUND", "UNAUTHORIZED"].includes(error.code)
  );
}
function sourceError<T>(error: unknown): DashboardSource<T> {
  if (
    error instanceof DashboardSourceLimited ||
    (error instanceof TRPCError && error.code === "PAYLOAD_TOO_LARGE")
  )
    return source("limited");
  return source(denied(error) ? "restricted" : "unavailable");
}
const READER_ROLES = new Set(["admin", "dono_obra", "pm", "observador"]);
export function createDashboardIntelligenceService(
  dependencies: DashboardIntelligenceDependencies
) {
  const loaders = { ...dashboardIntelligenceLoaders, ...dependencies.loaders };
  async function authorize(
    user: User,
    projectId: number
  ): Promise<DashboardProject> {
    const project = (await dependencies.assertProjectAccess(
      user,
      projectId
    )) as DashboardProject;
    if (!project || project.id !== projectId)
      throw new TRPCError({ code: "NOT_FOUND" });
    if (
      project.code.trim().toUpperCase() === "SIN01" &&
      user.role === "observador"
    )
      throw new TRPCError({ code: "FORBIDDEN" });
    await dependencies.assertProjectModuleAccess(user, projectId, "dashboard");
    return project;
  }
  async function snapshot(
    user: User,
    project: DashboardProject,
    input: DashboardIntelligenceInput,
    asOf: number
  ): Promise<DashboardProjectSnapshot> {
    const context: DashboardLoadContext = {
      project,
      user,
      year: input.year,
      month: input.month,
      asOf,
    };
    const enabled = modules(project);
    const isOperation = project.code.trim().toUpperCase() === "SIN01";
    const observer = user.role === "observador";
    async function read<T>(
      module: DashboardModule | null,
      load: (context: DashboardLoadContext) => Promise<T | null>,
      allowed = true,
      applicable = true
    ): Promise<DashboardSource<T>> {
      if (!applicable || (module && !enabled.includes(module)))
        return source("disabled");
      if (!allowed) return source("restricted");
      try {
        if (module)
          await dependencies.assertProjectModuleAccess(
            user,
            project.id,
            module
          );
        const data = await load(context);
        return source(data === null ? "empty" : "ready", data);
      } catch (error) {
        return sourceError(error);
      }
    }
    async function documentAccess() {
      if (dependencies.assertProjectFeatureAccess)
        await dependencies.assertProjectFeatureAccess(
          user,
          project.id,
          "documentacao"
        );
      else if (user.role === "pm") throw new TRPCError({ code: "FORBIDDEN" });
    }
    const [
      phases,
      weekly,
      monthly,
      kpi,
      waste,
      leed,
      siteReports,
      operation,
      certifications,
      reporting,
      calendar,
    ] = await Promise.all([
      read("timeline", loaders.phases, !observer),
      read("ficha", loaders.weekly, true, !isOperation),
      read("ficha", loaders.monthly, !observer, !isOperation),
      read("kpi", loaders.kpi, !observer, !isOperation),
      read("residuos", loaders.waste, !observer),
      read(
        "ficha",
        async ctx => {
          await documentAccess();
          return loaders.leed(ctx);
        },
        !observer,
        !isOperation
      ),
      read(
        "ficha",
        async ctx => {
          await documentAccess();
          return loaders.siteReports(ctx);
        },
        !observer,
        !isOperation && project.active !== 0
      ),
      read("operacao", loaders.operation, !observer, isOperation),
      read(
        "operacao",
        async ctx => {
          await documentAccess();
          return loaders.certifications(ctx);
        },
        ["admin", "dono_obra", "pm"].includes(user.role),
        project.code === "SIN01" && project.active === 1
      ),
      // loadControlWorkspace is intentionally NEVER invoked for DO or PM.
      read(null, loaders.reporting, user.role === "admin"),
      read("calendar", loaders.calendar, !observer),
    ]);
    let pmAccessModules: string | null = project.pmAccessModules ?? null;
    if (user.role === "pm" && pmAccessModules === null) {
      try {
        pmAccessModules = await loaders.pmModules(user.id, project.id);
      } catch {
        /* Source authorization above still enforces every PM override. */
      }
    }
    return {
      id: project.id,
      code: dashboardText(project.code, 80),
      name: dashboardText(project.name, 255),
      enabledModules: JSON.stringify(enabled),
      pmAccessModules,
      phases,
      weekly,
      monthly,
      kpi,
      waste,
      leed,
      siteReports,
      operation,
      certifications,
      reporting,
      calendar,
    };
  }
  return {
    async workspace(
      user: User,
      input: DashboardIntelligenceInput
    ): Promise<DashboardIntelligenceWorkspace> {
      if (!READER_ROLES.has(user.role))
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Sem acesso ao Dashboard.",
        });
      const portfolio = input.projectId === null;
      if (portfolio && !["admin", "dono_obra"].includes(user.role))
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Todos os Projetos é reservado a Admin e Dono de Obra.",
        });
      const asOf = (dependencies.now ?? Date.now)();
      let accessible: DashboardProject[];
      if (!portfolio) accessible = [await authorize(user, input.projectId!)];
      else {
        const candidateIds = dependencies.getAccessibleProjectIds
          ? Array.from(
              new Set(await dependencies.getAccessibleProjectIds(user))
            )
          : (await loaders.listProjects()).map(project => project.id);
        accessible = [];
        // Bounded concurrent authorization without reading any project's sources first.
        for (
          let offset = 0;
          offset < candidateIds.length;
          offset += DASHBOARD_PROJECT_PAGE_SIZE
        ) {
          const authorized = await Promise.all(
            candidateIds
              .slice(offset, offset + DASHBOARD_PROJECT_PAGE_SIZE)
              .map(async projectId => {
                try {
                  return await authorize(user, projectId);
                } catch (error) {
                  if (denied(error)) return null;
                  throw error;
                }
              })
          );
          accessible.push(
            ...authorized.filter(
              (project): project is DashboardProject => project !== null
            )
          );
        }
        accessible.sort((a, b) => a.id - b.id);
      }
      const page = portfolio
        ? accessible
            .filter(project => project.id > (input.projectCursor ?? 0))
            .slice(0, DASHBOARD_PROJECT_PAGE_SIZE)
        : accessible;
      const hasMore =
        portfolio &&
        accessible.some(
          project => project.id > (page.at(-1)?.id ?? input.projectCursor ?? 0)
        );
      const projects: DashboardProjectSnapshot[] = [];
      // At most three projects' sources concurrently; no source requests outside this page.
      for (let offset = 0; offset < page.length; offset += 3)
        projects.push(
          ...(await Promise.all(
            page
              .slice(offset, offset + 3)
              .map(project => snapshot(user, project, input, asOf))
          ))
        );
      let corporate: DashboardIntelligenceWorkspace["corporate"] = source(
        portfolio ? "restricted" : "disabled"
      );
      if (portfolio && ["admin", "dono_obra"].includes(user.role)) {
        try {
          corporate = source(
            "ready",
            await loaders.corporate(user, input.year, asOf)
          );
        } catch (error) {
          corporate = sourceError(error);
        }
      }
      return {
        scope: portfolio ? "portfolio" : "project",
        year: input.year,
        month: input.month,
        asOf,
        projects,
        corporate,
        nextProjectCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
        totalAccessibleProjects: accessible.length,
      };
    },
  };
}
export function createDashboardIntelligenceRouter(
  dependencies: DashboardIntelligenceDependencies
) {
  const service = createDashboardIntelligenceService(dependencies);
  return router({
    workspace: protectedProcedure
      .input(dashboardIntelligenceInput)
      .query(({ ctx, input }) => service.workspace(ctx.user, input)),
  });
}
export type DashboardIntelligenceRouter = ReturnType<
  typeof createDashboardIntelligenceRouter
>;
