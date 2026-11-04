import { TRPCError } from "@trpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import * as db from "./db";
import { appSettings, calendarEvents, kpiMetrics } from "../drizzle/schema";
import {
  FORECAST_EVENT_KINDS,
  WEEK_MS,
  buildWeeklySeries,
  forecastKpi,
  isoMonday,
  isoWeek,
  metricSemantics,
  normalizedComparator,
  utcMonday,
  type ForecastContributor,
  type ForecastEvent,
  type ForecastSettings,
  type ForecastValue,
  type ForecastWorkspace,
} from "../shared/kpi-forecast";
export const forecastId = z.number().int().positive().max(2147483647);
const timestamp = z
  .number()
  .int()
  .min(Date.UTC(2000, 0, 1))
  .max(Date.UTC(2100, 0, 1))
  .refine(n => n % 86400000 === 0, "Use UTC midnight / Use meia-noite UTC.");
const comparable = z.strictObject({
  projectId: forecastId,
  metricId: forecastId,
  weight: z.number().min(0.01).max(1),
  compatiblePhase: z.boolean(),
});
export const forecastSettingsSchema = z
  .strictObject({
    version: z.literal(1),
    metricConfigs: z
      .array(
        z.strictObject({
          metricId: forecastId,
          domain: z.enum(["consumption", "incident", "other"]).optional(),
          aggregation: z.enum(["sum", "average", "exclude"]).optional(),
          scenarioBaseline: z.number().finite().min(0).max(1e12).optional(),
          comparables: z.array(comparable).max(6).optional(),
          eventAdjustments: z
            .array(
              z.strictObject({
                kind: z.enum(FORECAST_EVENT_KINDS),
                percent: z.number().finite().min(-90).max(200),
              })
            )
            .max(6)
            .optional(),
        })
      )
      .max(20),
  })
  .superRefine((s, ctx) => {
    if (
      new Set(s.metricConfigs.map(c => c.metricId)).size !==
      s.metricConfigs.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Duplicate metrics / Métricas repetidas.",
      });
    for (const c of s.metricConfigs) {
      if (
        new Set(c.comparables?.map(p => p.projectId)).size !==
        (c.comparables?.length ?? 0)
      )
        ctx.addIssue({
          code: "custom",
          message: "Duplicate comparators / Comparadores repetidos.",
        });
      if (
        new Set(c.eventAdjustments?.map(e => e.kind)).size !==
        (c.eventAdjustments?.length ?? 0)
      )
        ctx.addIssue({
          code: "custom",
          message: "Duplicate event kinds / Tipos de evento repetidos.",
        });
    }
  });
export const forecastEventSchema = z
  .strictObject({
    projectId: forecastId,
    id: forecastId.optional(),
    name: z.string().trim().min(1).max(240),
    kind: z.enum(FORECAST_EVENT_KINDS),
    notes: z.string().trim().max(2000).default(""),
    firstDate: timestamp,
    endDate: timestamp,
    metricIds: z.array(forecastId).max(20).optional(),
    confirmed: z.boolean(),
    ownerId: forecastId.nullable().optional(),
  })
  .refine(
    e => e.endDate >= e.firstDate && e.endDate - e.firstDate <= 104 * WEEK_MS,
    "Invalid date range / Intervalo de datas inválido."
  );
export type ForecastActor = { id: number; role: string };
export type AssertForecastProject = (
  user: any,
  projectId: number,
  module: "kpi"
) => Promise<{ id: number; name: string; code?: string }>;
export type WorkspaceInput = {
  projectId: number;
  metricId?: number;
  horizonWeeks?: number;
  comparisonProjectIds?: number[];
};
const denied = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "Sem acesso ao âmbito pedido / Requested scope unavailable.",
  });
export function assertForecastActor(user: ForecastActor, write = false) {
  if (
    write
      ? user.role !== "admin"
      : !["admin", "dono_obra", "pm"].includes(user.role)
  )
    throw denied();
}
async function database() {
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return database;
}
async function metrics() {
  return (await database())
    .select()
    .from(kpiMetrics)
    .where(eq(kpiMetrics.active, 1))
    .orderBy(kpiMetrics.sortOrder, kpiMetrics.id)
    .limit(20);
}
export async function assertForecastScope(
  user: ForecastActor,
  projectId: number,
  assertProjectModuleAccess: AssertForecastProject
) {
  assertForecastActor(user);
  // PM assignments checked before the existing helper (which otherwise distinguishes missing project IDs).
  if (
    user.role === "pm" &&
    !(await db.getUserProjects(user.id)).some(p => p.projectId === projectId)
  )
    throw denied();
  try {
    const project = await assertProjectModuleAccess(user, projectId, "kpi");
    return { id: project.id, name: project.name, code: project.code };
  } catch (error) {
    if (
      error instanceof TRPCError &&
      ["NOT_FOUND", "FORBIDDEN"].includes(error.code)
    )
      throw denied();
    throw error;
  }
}
async function readSettings(projectId: number): Promise<ForecastSettings> {
  const row = (
    await (
      await database()
    )
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, `kpi_forecast_settings:${projectId}`))
      .limit(1)
  )[0];
  try {
    const parsed = forecastSettingsSchema.safeParse(
      JSON.parse(row?.value ?? "null")
    );
    if (parsed.success) return parsed.data;
  } catch {
    /* Old/invalid settings never become executable config. */
  }
  return { version: 1, metricConfigs: [] };
}
export function parseForecastEvent(
  row: typeof calendarEvents.$inferSelect
): ForecastEvent | null {
  if (
    row.sourceType !== "kpi_forecast_event" ||
    row.category !== "forecast_context" ||
    !row.projectId ||
    row.active !== 1
  )
    return null;
  try {
    const m = JSON.parse(row.description ?? "null");
    const parsed = forecastEventSchema.safeParse({
      projectId: row.projectId,
      id: row.id,
      name: row.name,
      kind: m.kind,
      notes: m.notes ?? "",
      firstDate: row.firstDate,
      endDate: m.endDate,
      confirmed: m.confirmed,
      metricIds: m.metricIds,
      ownerId: row.ownerId,
    });
    return parsed.success
      ? { ...parsed.data, id: row.id, ownerName: row.ownerName }
      : null;
  } catch {
    return null;
  }
}
async function events(projectId: number): Promise<ForecastEvent[]> {
  const rows = await (
    await database()
  )
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.projectId, projectId),
        eq(calendarEvents.sourceType, "kpi_forecast_event"),
        eq(calendarEvents.category, "forecast_context"),
        eq(calendarEvents.active, 1)
      )
    )
    .orderBy(calendarEvents.firstDate)
    .limit(513);
  if (rows.length > 512)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Limite de 512 eventos por projeto / 512 events per project limit.",
    });
  return rows
    .map(parseForecastEvent)
    .filter((e): e is ForecastEvent => e !== null);
}
async function historyData(
  projectId: number,
  metricIds: number[],
  asOf: number
): Promise<{ rows: ForecastValue[]; contributors: ForecastContributor[] }> {
  if (!metricIds.length) return { rows: [], contributors: [] };
  const database = await db.getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const end = utcMonday(asOf) - WEEK_MS,
    first = isoWeek(end - 103 * WEEK_MS),
    last = isoWeek(end);
  const result = await database.execute(
    sql`SELECT ks.id AS submissionId, ks.companyId, ks.sourceType, ks.status, ks.weekNumber, ks.weekYear, kv.metricId, kv.value FROM kpi_submissions ks JOIN kpi_values kv ON kv.submissionId = ks.id WHERE ks.projectId = ${projectId} AND (ks.status = 'submitted' OR (ks.status = 'partial' AND ks.sourceType = 'ee_partner')) AND kv.metricId IN (${sql.join(
      metricIds.map(id => sql`${id}`),
      sql`, `
    )}) AND (ks.weekYear > ${first.weekYear} OR (ks.weekYear = ${first.weekYear} AND ks.weekNumber >= ${first.weekNumber})) AND (ks.weekYear < ${last.weekYear} OR (ks.weekYear = ${last.weekYear} AND ks.weekNumber <= ${last.weekNumber})) ORDER BY ks.weekYear, ks.weekNumber, kv.id DESC LIMIT 100001`
  );
  const rows = (result as any)[0] as ForecastValue[];
  if (rows.length > 100000)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Histórico demasiado extenso / History exceeds bounded query limit.",
    });
  const companies = (
    (await database.execute(
      sql`SELECT pc.companyId, pc.startWeek, pc.startYear, pc.endWeek, pc.endYear FROM project_companies pc JOIN companies c ON c.id = pc.companyId WHERE pc.projectId = ${projectId} AND c.companyType IN ('ee', 'ee_partner') LIMIT 1001`
    )) as any
  )[0] as {
    companyId: number;
    startWeek: number | null;
    startYear: number | null;
    endWeek: number | null;
    endYear: number | null;
  }[];
  if (companies.length > 1000) throw new TRPCError({ code: "BAD_REQUEST" });
  return {
    rows,
    contributors: companies.map(c => ({
      companyId: Number(c.companyId),
      start:
        c.startYear && c.startWeek ? isoMonday(c.startYear, c.startWeek) : null,
      end: c.endYear && c.endWeek ? isoMonday(c.endYear, c.endWeek) : null,
    })),
  };
}
export function createForecastData(
  assertProjectModuleAccess: AssertForecastProject
) {
  async function allowedOptions(user: ForecastActor) {
    const candidates =
      user.role === "pm"
        ? await db.getUserProjects(user.id)
        : await db.getAllProjects();
    const options: { id: number; name: string }[] = [];
    for (const candidate of candidates) {
      const id = "projectId" in candidate ? candidate.projectId : candidate.id;
      try {
        const p = await assertForecastScope(
          user,
          id,
          assertProjectModuleAccess
        );
        options.push({ id: p.id, name: p.name });
      } catch (e) {
        if (!(e instanceof TRPCError) || e.code !== "FORBIDDEN") throw e;
      }
    }
    return options;
  }
  return {
    async workspace(
      user: ForecastActor,
      input: WorkspaceInput,
      asOf = Date.now()
    ): Promise<ForecastWorkspace> {
      const project = await assertForecastScope(
        user,
        input.projectId,
        assertProjectModuleAccess
      );
      const [catalog, rawSettings, ownEvents, comparatorOptions] =
        await Promise.all([
          metrics(),
          readSettings(input.projectId),
          events(input.projectId),
          allowedOptions(user),
        ]);
      const allowed = new Set(comparatorOptions.map(p => p.id));
      // Filter stored comparables as well: permission revocation must not leak names/IDs or learned statistics.
      const settings: ForecastSettings = {
        ...rawSettings,
        metricConfigs: rawSettings.metricConfigs
          .filter(c => catalog.some(m => m.id === c.metricId))
          .map(c => ({
            ...c,
            comparables: c.comparables?.filter(
              p =>
                allowed.has(p.projectId) &&
                p.projectId !== input.projectId &&
                catalog.some(m => m.id === p.metricId)
            ),
          })),
      };
      const selected = input.metricId
        ? catalog.find(m => m.id === input.metricId)
        : catalog[0];
      if (input.metricId && !selected)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Métrica indisponível / Metric unavailable.",
        });
      const warnings = ["disjoint_ee_eep", "comparators_context_only"];
      if (!catalog.length) warnings.push("no_real_metrics");
      if (!selected)
        return {
          project,
          canManage: user.role === "admin",
          asOf,
          settings,
          metrics: catalog,
          events: ownEvents,
          result: null,
          comparators: [],
          comparatorOptions: comparatorOptions.filter(p => p.id !== project.id),
          warnings,
        };
      const config = settings.metricConfigs.find(
        c => c.metricId === selected.id
      );
      const requested = Array.from(new Set(input.comparisonProjectIds ?? []));
      if (requested.some(id => id === project.id || !allowed.has(id)))
        throw denied();
      const own = await historyData(project.id, [selected.id], asOf);
      const history = buildWeeklySeries(
        selected,
        own.rows,
        ownEvents,
        asOf,
        config,
        own.contributors
      );
      const result = forecastKpi(
        selected,
        history,
        ownEvents,
        input.horizonWeeks,
        asOf,
        config
      );
      const comparators: ForecastWorkspace["comparators"] = [];
      for (const id of requested) {
        // Check again immediately before reading this project's numeric/event data.
        const other = await assertForecastScope(
          user,
          id,
          assertProjectModuleAccess
        );
        const mapping = config?.comparables?.find(p => p.projectId === id),
          otherMetric = catalog.find(
            m => m.id === (mapping?.metricId ?? selected.id)
          );
        if (
          project.code === "SIN01" ||
          other.code === "SIN01" ||
          !mapping?.compatiblePhase ||
          !otherMetric ||
          otherMetric.unit !== selected.unit ||
          otherMetric.category !== selected.category ||
          metricSemantics(otherMetric).aggregation !==
            metricSemantics(selected, config).aggregation
        ) {
          warnings.push("comparison_requires_phase_units");
          continue;
        }
        const otherConfig = (await readSettings(id)).metricConfigs.find(
          c => c.metricId === otherMetric.id
        );
        const [data, context] = await Promise.all([
          historyData(id, [otherMetric.id], asOf),
          events(id),
        ]);
        const series = buildWeeklySeries(
          otherMetric,
          data.rows,
          context,
          asOf,
          otherConfig,
          data.contributors
        );
        comparators.push(
          normalizedComparator(
            id,
            other.name,
            otherMetric,
            series,
            mapping.weight
          )
        );
      }
      const totalWeight = comparators.reduce((s, c) => s + c.weight, 0);
      if (totalWeight > 0) for (const c of comparators) c.weight /= totalWeight;
      return {
        project,
        canManage: user.role === "admin",
        asOf,
        settings,
        metrics: catalog,
        events: ownEvents,
        result,
        comparators,
        comparatorOptions: comparatorOptions.filter(p => p.id !== project.id),
        warnings: Array.from(new Set(warnings)),
      };
    },
    async saveSettings(
      user: ForecastActor,
      projectId: number,
      settings: ForecastSettings
    ) {
      assertForecastActor(user, true);
      await assertForecastScope(user, projectId, assertProjectModuleAccess);
      const parsed = forecastSettingsSchema.parse(settings),
        catalog = await metrics();
      if (
        parsed.metricConfigs.some(c => !catalog.some(m => m.id === c.metricId))
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Métrica indisponível / Metric unavailable.",
        });
      // Authorize every comparator before any validation that could reveal metric/project existence.
      for (const c of parsed.metricConfigs)
        for (const p of c.comparables ?? []) {
          if (p.projectId === projectId) throw denied();
          await assertForecastScope(
            user,
            p.projectId,
            assertProjectModuleAccess
          );
          if (!catalog.some(m => m.id === p.metricId))
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Comparação indisponível / Comparison unavailable.",
            });
        }
      const value = JSON.stringify(parsed);
      await (
        await database()
      )
        .insert(appSettings)
        .values({ key: `kpi_forecast_settings:${projectId}`, value })
        .onDuplicateKeyUpdate({ set: { value } });
      await db.insertAuditLog(
        user.id,
        "",
        "kpi_forecast_settings_saved",
        "projects",
        projectId,
        null,
        value
      );
      return { success: true as const };
    },
    async saveEvent(
      user: ForecastActor,
      input: z.infer<typeof forecastEventSchema>
    ) {
      assertForecastActor(user, true);
      await assertForecastScope(
        user,
        input.projectId,
        assertProjectModuleAccess
      );
      const parsed = forecastEventSchema.parse(input),
        database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const scope = and(
        eq(calendarEvents.projectId, parsed.projectId),
        eq(calendarEvents.sourceType, "kpi_forecast_event"),
        eq(calendarEvents.category, "forecast_context"),
        eq(calendarEvents.active, 1)
      );
      if (
        parsed.id &&
        !(
          await database
            .select({ id: calendarEvents.id })
            .from(calendarEvents)
            .where(and(scope, eq(calendarEvents.id, parsed.id)))
            .limit(1)
        ).length
      )
        throw denied();
      const catalog = await metrics();
      if (parsed.metricIds?.some(id => !catalog.some(m => m.id === id)))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Métrica indisponível / Metric unavailable.",
        });
      let ownerName: string | null = null;
      if (parsed.ownerId) {
        const owner = await db.getUserById(parsed.ownerId),
          assignments = await db.getProjectUsers(parsed.projectId);
        if (
          !owner ||
          owner.accountStatus !== "active" ||
          !owner.email ||
          !assignments.some(a => a.userId === parsed.ownerId)
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Responsável não atribuído / Owner is not assigned.",
          });
        ownerName = owner.fullName || owner.name || owner.email;
      }
      const description = JSON.stringify({
        kind: parsed.kind,
        notes: parsed.notes,
        metricIds: parsed.metricIds,
        confirmed: parsed.confirmed,
        endDate: parsed.endDate,
      });
      // No nextDate, recurrence, delivery or notification: these are manually recorded context dates.
      const values = {
        name: parsed.name,
        firstDate: parsed.firstDate,
        description,
        nextDate: null,
        periodicity: null,
        status: parsed.confirmed
          ? ("confirmed" as const)
          : ("pending" as const),
        ownerId: parsed.ownerId ?? null,
        ownerName,
      };
      let id = parsed.id;
      if (id)
        await database
          .update(calendarEvents)
          .set(values)
          .where(and(scope, eq(calendarEvents.id, id)));
      else {
        if ((await events(parsed.projectId)).length >= 512)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Limite de eventos atingido / Event limit reached.",
          });
        const result = await database
          .insert(calendarEvents)
          .values({
            ...values,
            projectId: parsed.projectId,
            sourceType: "kpi_forecast_event",
            category: "forecast_context",
            active: 1,
            createdBy: user.id,
          });
        id = Number((result as any)[0].insertId);
      }
      await db.insertAuditLog(
        user.id,
        "",
        "kpi_forecast_event_saved",
        "calendar_events",
        id!,
        null,
        description
      );
      return { success: true as const, id: id! };
    },
    async deleteEvent(user: ForecastActor, projectId: number, id: number) {
      assertForecastActor(user, true);
      await assertForecastScope(user, projectId, assertProjectModuleAccess);
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const scope = and(
        eq(calendarEvents.projectId, projectId),
        eq(calendarEvents.id, id),
        eq(calendarEvents.sourceType, "kpi_forecast_event"),
        eq(calendarEvents.category, "forecast_context"),
        eq(calendarEvents.active, 1)
      );
      if (
        !(
          await database
            .select({ id: calendarEvents.id })
            .from(calendarEvents)
            .where(scope)
            .limit(1)
        ).length
      )
        throw denied();
      await database.update(calendarEvents).set({ active: 0 }).where(scope);
      await db.insertAuditLog(
        user.id,
        "",
        "kpi_forecast_event_deleted",
        "calendar_events",
        id,
        null,
        null
      );
      return { success: true as const };
    },
  };
}
