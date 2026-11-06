import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import * as schema from "../drizzle/schema";
import type { Project, User } from "../drizzle/schema";
import type {
  DashboardCalendarData,
  DashboardCorporateData,
  DashboardKpiData,
  DashboardLeedData,
  DashboardMonthlyData,
  DashboardOperationData,
  DashboardPhaseData,
  DashboardReportingData,
  DashboardSiteReportsData,
  DashboardWasteData,
  DashboardWeeklyData,
} from "../shared/dashboard-intelligence";
import { buildDashboardOperationSeries } from "./dashboard-operation-series";
import type { DashboardCertificationSummary } from "../shared/dashboard-certification-summary";
import { buildDashboardCertificationSummary } from "./dashboard-certification-summary";
import { readSin01Workspace } from "./sin01-certifications-data";
import { DCAPE_PHASES } from "../shared/phases";
import {
  logicalDcapeItems,
  logicalStatus,
  isTimelinePhaseApplicable,
} from "../client/src/lib/dcape-presentation";
import { metricSemantics, numericValue } from "../shared/kpi-forecast";
import { buildLeedStrategySummary } from "../shared/leed-strategy";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { canEditMonthly, monthlySummary } from "../shared/monthly-inspection";
import * as db from "./db";
import { listMonthlyReports } from "./monthly-inspection-data";
import {
  enrichSiteReportList,
  getSiteReportCompanies,
} from "./leed-site-reports-data";
import { loadControlWorkspace } from "./reporting-control-data";

export const DASHBOARD_PROJECT_PAGE_SIZE = 12;
export const DASHBOARD_SOURCE_LIMIT = 4000;
export const DASHBOARD_KPI_VALUE_LIMIT = 100000;
export const DASHBOARD_OPERATION_LIMIT = 12000;
export class DashboardSourceLimited extends Error {}
/** An overflowing source has no numerical result: a partial total is not zero. */
export function withinDashboardLimit<T>(
  rows: T[],
  cap = DASHBOARD_SOURCE_LIMIT
): T[] {
  if (rows.length > cap)
    throw new DashboardSourceLimited("Dashboard source limit exceeded");
  return rows;
}
async function database() {
  const connection = await db.getDb();
  if (!connection) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  return connection;
}
export type DashboardProject = Pick<
  Project,
  "id" | "code" | "name" | "enabledModules"
> & { active?: number; pmAccessModules?: string | null };
export type DashboardLoadContext = {
  project: DashboardProject;
  user: User;
  year: number;
  month: number;
  asOf: number;
};
function yearRange(year: number) {
  return { start: Date.UTC(year, 0, 1), end: Date.UTC(year + 1, 0, 1) };
}
export function dashboardTimestamp(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}
/** Free text can contain a pasted private URL; only brief non-link text is emitted. */
export function dashboardText(value: unknown, length = 500): string {
  return String(value ?? "")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/[\x00-\x1f]/g, " ")
    .slice(0, length);
}

type PhaseMeasure = {
  id: number;
  number: string;
  description: string;
  sectionId: number;
  orderIndex?: number;
  projectId?: number | null;
  catalogueScope?: string;
};
type PhaseStatus = {
  measureId: number;
  trackingStatus?: string | null;
  status?: string | null;
  ownerName?: string | null;
  updatedAt?: unknown;
};
type PhaseUpdate = {
  measureId: number;
  updateText: string;
  createdAt: unknown;
};
export function aggregateDashboardPhases(
  code: string,
  measures: PhaseMeasure[],
  statuses: PhaseStatus[],
  updates: PhaseUpdate[]
): DashboardPhaseData {
  const statusMap = Object.fromEntries(
    statuses.map(row => [row.measureId, row])
  );
  const phaseResults = DCAPE_PHASES.filter(phase =>
    isTimelinePhaseApplicable(code, phase.key)
  ).map(phase => {
    const obligations = logicalDcapeItems(
      measures.filter(
        row =>
          row.catalogueScope === undefined || row.catalogueScope === "dcape"
      ),
      phase.key
    );
    const pending = obligations
      .filter(item => logicalStatus(item, statusMap) !== "concluido")
      .map(item => {
        const itemIds = new Set(item.items.map(child => child.id));
        const latest = updates
          .filter(row => itemIds.has(row.measureId))
          .sort(
            (a, b) =>
              (dashboardTimestamp(b.createdAt) ?? 0) -
              (dashboardTimestamp(a.createdAt) ?? 0)
          )[0];
        const owners = Array.from(
          new Set(
            item.items
              .map(child => statusMap[child.id]?.ownerName)
              .filter(Boolean)
          )
        );
        const dates = item.items
          .map(child => dashboardTimestamp(statusMap[child.id]?.updatedAt))
          .filter((date): date is number => date !== null);
        return {
          id:
            item.items.find(child => child.number.trim() === item.key)?.id ??
            item.items[0].id,
          number: item.number,
          label: dashboardText(item.description),
          status: logicalStatus(item, statusMap),
          owner: owners.length ? dashboardText(owners.join(" / ")) : null,
          update: latest ? dashboardText(latest.updateText) : null,
          updatedAt:
            dashboardTimestamp(latest?.createdAt) ??
            (dates.length ? Math.max(...dates) : null),
        };
      });
    return {
      phase,
      total: obligations.length,
      completed: obligations.length - pending.length,
      pending,
    };
  });
  const currentIndex = phaseResults.findIndex(
    row => row.total > 0 && row.pending.length > 0
  );
  return {
    rows: phaseResults.map(({ phase, total, completed, pending }) => ({
      key: phase.key,
      name: phase.name,
      nameEn: phase.nameEn,
      total,
      completed,
      pending: pending.length,
    })),
    current: phaseResults[currentIndex]?.phase.key ?? null,
    next:
      currentIndex >= 0
        ? (phaseResults.slice(currentIndex + 1).find(row => row.total > 0)
            ?.phase.key ?? null)
        : null,
    pending: phaseResults.flatMap(row => row.pending),
  };
}

export function aggregateDashboardWeekly(
  rows: {
    companyId: number;
    companyName: string | null;
    weekNumber: number;
    status: string;
  }[]
): DashboardWeeklyData {
  const empty = () => ({ approved: 0, review: 0, rejected: 0, draft: 0 });
  const series = new Map<number, ReturnType<typeof empty>>();
  const companies = new Map<number, DashboardWeeklyData["companies"][number]>();
  const total = empty();
  let records = 0;
  for (const row of rows) {
    const key =
      row.status === "approved"
        ? "approved"
        : ["submitted", "under_review"].includes(row.status)
          ? "review"
          : row.status === "rejected"
            ? "rejected"
            : row.status === "draft"
              ? "draft"
              : null;
    if (!key) continue;
    const week = series.get(row.weekNumber) ?? empty();
    const company = companies.get(row.companyId) ?? {
      id: row.companyId,
      name: dashboardText(row.companyName || `#${row.companyId}`),
      ...empty(),
      lastWeek: null,
    };
    total[key]++;
    week[key]++;
    company[key]++;
    records++;
    company.lastWeek = Math.max(company.lastWeek ?? 0, row.weekNumber);
    series.set(row.weekNumber, week);
    companies.set(row.companyId, company);
  }
  return {
    total: records,
    ...total,
    series: Array.from(series, ([week, counts]) => ({ week, ...counts })).sort(
      (a, b) => a.week - b.week
    ),
    companies: Array.from(companies.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
  };
}

type KpiMetric = Pick<
  schema.KpiMetric,
  "id" | "name" | "nameEn" | "unit" | "category" | "inputType" | "formulaType"
>;
type KpiRow = {
  submissionId: number;
  companyId: number;
  weekNumber: number;
  metricId: number;
  status: string | null;
  value: unknown;
};
export function dashboardKpiAggregation(
  metric: KpiMetric
): "sum" | "average" | "none" {
  const unit = metric.unit
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  // Ratios require their numerator/denominator; averaging them would fabricate a project ratio.
  if (
    metric.formulaType ||
    ["calculated", "formula"].includes(metric.inputType) ||
    /[/%]|\b(ratio|indice|index|intensity|intensidade)\b/.test(unit)
  )
    return "none";
  if (/^(°?c|°?f|kelvin|k|db(?:\(a\))?)$/.test(unit)) return "average";
  // Here aggregation is CROSS-COMPANY within one week, not a temporal total.
  // An effective workforce is the sum of companies' snapshots for that week.
  if (
    /^(pessoas|persons|people|workers|trabalhadores|n[.º°o]*|numero|number|count|counts|un|unid\.?|unidades|units|#|incidentes|incidents)$/.test(
      unit
    )
  )
    return "sum";
  const aggregation = metricSemantics(metric).aggregation;
  return aggregation === "exclude" ? "none" : aggregation;
}
export function aggregateDashboardKpi(
  metrics: KpiMetric[],
  rows: KpiRow[]
): DashboardKpiData {
  const submitted = rows.filter(row =>
    ["submitted", "partial"].includes(row.status ?? "")
  );
  const results = metrics.map(metric => {
    const aggregation = dashboardKpiAggregation(metric);
    const weeks = new Map<number, Map<number, number | null>>();
    for (const row of submitted.filter(row => row.metricId === metric.id)) {
      const entries =
        weeks.get(row.weekNumber) ?? new Map<number, number | null>();
      entries.set(row.companyId, numericValue(row.value));
      weeks.set(row.weekNumber, entries);
    }
    const series = Array.from(weeks, ([week, entries]) => {
      const values = Array.from(entries.values()).filter(
        (value): value is number => value !== null
      );
      const contributors = values.length;
      const value =
        !contributors || aggregation === "none"
          ? null
          : values.reduce((sum, item) => sum + item, 0) /
            (aggregation === "average" ? contributors : 1);
      return { week, value, contributors };
    }).sort((a, b) => a.week - b.week);
    // This is a weekly snapshot, NEVER the sum of a workforce over the year.
    const latest = series.at(-1);
    return {
      id: metric.id,
      name: dashboardText(metric.name),
      nameEn: dashboardText(metric.nameEn || metric.name),
      unit: metric.unit,
      category: metric.category,
      aggregation,
      series,
      latestValue: latest?.value ?? null,
      latestWeek: latest?.week ?? null,
    };
  });
  return {
    metrics: results,
    submittedWeeks: new Set(submitted.map(row => row.weekNumber)).size,
    contributionCount: new Set(submitted.map(row => row.submissionId)).size,
  };
}

type WasteRow = Pick<
  schema.WasteEgar,
  | "date"
  | "quantity"
  | "correctedQuantity"
  | "destination"
  | "lerCode"
  | "designation"
>;
export function aggregateDashboardWaste(
  rows: WasteRow[],
  year: number
): DashboardWasteData {
  const selected = rows.filter(
    row => new Date(row.date).getUTCFullYear() === year
  );
  const months = new Map<
    number,
    { month: number; tonnes: number; records: number }
  >();
  const destinations = new Map<string, number>();
  const streams = new Map<
    string,
    { code: string; name: string; tonnes: number }
  >();
  let tonnes = 0,
    invalid = 0;
  for (const row of selected) {
    const month = new Date(row.date).getUTCMonth() + 1;
    const bucket = months.get(month) ?? { month, tonnes: 0, records: 0 };
    bucket.records++;
    months.set(month, bucket);
    // A nonblank correction is authoritative even if invalid. Do not fall back to the original.
    const raw =
      row.correctedQuantity !== null && row.correctedQuantity.trim() !== ""
        ? row.correctedQuantity
        : row.quantity;
    const quantity = numericValue(raw);
    if (quantity === null || quantity < 0) {
      invalid++;
      continue;
    }
    tonnes += quantity;
    bucket.tonnes += quantity;
    const destination = row.destination ?? "unknown";
    destinations.set(
      destination,
      (destinations.get(destination) ?? 0) + quantity
    );
    const stream = streams.get(row.lerCode) ?? {
      code: row.lerCode,
      name: dashboardText(row.designation),
      tonnes: 0,
    };
    stream.tonnes += quantity;
    streams.set(row.lerCode, stream);
  }
  return {
    records: selected.length,
    tonnes,
    invalid,
    destinations: Array.from(destinations, ([key, value]) => ({
      key,
      tonnes: value,
    })),
    months: Array.from(months.values()).sort((a, b) => a.month - b.month),
    streams: Array.from(streams.values()).sort((a, b) => b.tonnes - a.tonnes),
  };
}

export function aggregateDashboardLeed(
  certification: schema.LeedCertification,
  credits: schema.LeedCredit[]
): DashboardLeedData {
  const result = buildLeedStrategySummary(certification, credits);
  if (
    result.decisionMaximumPoints === null ||
    result.categories.some(area => area.decisionMaximumPoints === null)
  )
    throw new Error("Unknown LEED maximum");
  // Contract has non-null totals. Unknown selected scenario cells cannot honestly be rendered as zero.
  if (result.categories.some(area => area.unknownSelectedCount > 0))
    throw new Error("Unknown LEED planned points");
  return {
    certificationId: certification.id,
    version: certification.leedSystem,
    targetLevel: certification.targetLevel,
    plannedPoints: result.currentPoints,
    confirmedPoints: result.verifiedSelectedPoints,
    maxPoints: result.decisionMaximumPoints,
    areas: result.categories.map(area => ({
      key: area.category,
      name: area.category,
      planned: area.currentPoints,
      confirmed: area.verifiedSelectedPoints,
      max: area.decisionMaximumPoints!,
    })),
  };
}

export function aggregateDashboardCalendar(
  rows: Pick<
    schema.CalendarEvent,
    | "id"
    | "name"
    | "nextDate"
    | "firstDate"
    | "status"
    | "ownerName"
    | "sourceType"
    | "projectId"
  >[],
  projectId: number | null,
  year: number,
  asOf: number
): DashboardCalendarData {
  const currentYear = new Date(asOf).getUTCFullYear();
  return {
    events: rows
      .filter(row => row.projectId === projectId)
      .filter(row => {
        const date = row.nextDate ?? row.firstDate;
        return (
          new Date(date).getUTCFullYear() === year ||
          (year === currentYear &&
            row.status === "pending" &&
            date >= asOf &&
            date <= asOf + 30 * 86400000)
        );
      })
      .map(row => ({
        id: row.id,
        name: dashboardText(row.name),
        date: row.nextDate ?? row.firstDate,
        status: row.status,
        owner: row.ownerName ? dashboardText(row.ownerName) : null,
        sourceType: row.sourceType,
        corporate: projectId === null,
      }))
      .sort((a, b) => (a.date ?? 0) - (b.date ?? 0)),
  };
}

export function aggregateDashboardIso(
  rows: Pick<
    schema.StandardsAssessmentRow,
    "projectId" | "scopeKey" | "standardId" | "requirementId" | "status"
  >[]
): DashboardCorporateData["iso"] {
  const corporate = rows.filter(
    row => row.projectId === null && row.scopeKey === "corporate"
  );
  return STANDARD_CATALOG.filter(standard =>
    corporate.some(row => row.standardId === standard.id)
  ).map(standard => {
    const selected = corporate.filter(row => row.standardId === standard.id);
    return {
      code: standard.code,
      title: standard.title.pt,
      assessed: selected.filter(row => row.status !== "not_started").length,
      verified: selected.filter(row => row.status === "verified").length,
      pending: selected.filter(row =>
        ["not_started", "in_progress", "under_review"].includes(row.status)
      ).length,
    };
  });
}

async function loadCalendar(
  projectId: number | null,
  year: number,
  asOf: number
): Promise<DashboardCalendarData> {
  const connection = await database();
  const { start, end } = yearRange(year);
  const date = sql<number>`coalesce(${schema.calendarEvents.nextDate}, ${schema.calendarEvents.firstDate})`;
  const rows = withinDashboardLimit(
    await connection
      .select({
        id: schema.calendarEvents.id,
        name: schema.calendarEvents.name,
        nextDate: schema.calendarEvents.nextDate,
        firstDate: schema.calendarEvents.firstDate,
        status: schema.calendarEvents.status,
        ownerName: schema.calendarEvents.ownerName,
        sourceType: schema.calendarEvents.sourceType,
        projectId: schema.calendarEvents.projectId,
      })
      .from(schema.calendarEvents)
      .where(
        and(
          projectId === null
            ? isNull(schema.calendarEvents.projectId)
            : eq(schema.calendarEvents.projectId, projectId),
          eq(schema.calendarEvents.active, 1),
          or(
            and(gte(date, start), lt(date, end)),
            new Date(asOf).getUTCFullYear() === year
              ? and(
                  eq(schema.calendarEvents.status, "pending"),
                  gte(date, asOf),
                  lt(date, asOf + 30 * 86400000 + 1)
                )
              : undefined
          )
        )
      )
      .orderBy(asc(date), asc(schema.calendarEvents.id))
      .limit(DASHBOARD_SOURCE_LIMIT + 1)
  );
  return aggregateDashboardCalendar(rows, projectId, year, asOf);
}

export const dashboardIntelligenceLoaders = {
  async listProjects(): Promise<DashboardProject[]> {
    await database();
    return db.getAllProjects();
  },
  async pmModules(userId: number, projectId: number): Promise<string | null> {
    await database();
    return (
      (await db.getUserProjects(userId)).find(
        row => row.projectId === projectId
      )?.accessModules ?? null
    );
  },
  async phases({
    project,
  }: DashboardLoadContext): Promise<DashboardPhaseData | null> {
    const connection = await database();
    // Both sides of the catalogue ownership edge are scoped; weekly responses are not consulted.
    const measures = withinDashboardLimit(
      await connection
        .select({
          id: schema.measures.id,
          number: schema.measures.number,
          description: schema.measures.description,
          sectionId: schema.measures.sectionId,
          orderIndex: schema.measures.orderIndex,
          catalogueScope: schema.measures.catalogueScope,
        })
        .from(schema.measures)
        .innerJoin(
          schema.sections,
          eq(schema.sections.id, schema.measures.sectionId)
        )
        .where(
          and(
            eq(schema.measures.projectId, project.id),
            eq(schema.sections.projectId, project.id),
            eq(schema.measures.catalogueScope, "dcape"),
            eq(schema.sections.catalogueScope, "dcape")
          )
        )
        .orderBy(asc(schema.measures.orderIndex))
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    if (!measures.length) return null;
    const [statuses, updates] = await Promise.all([
      connection
        .select({
          measureId: schema.phaseMeasureStatuses.measureId,
          trackingStatus: schema.phaseMeasureStatuses.trackingStatus,
          status: schema.phaseMeasureStatuses.status,
          ownerName: schema.phaseMeasureStatuses.ownerName,
          updatedAt: schema.phaseMeasureStatuses.updatedAt,
        })
        .from(schema.phaseMeasureStatuses)
        .where(eq(schema.phaseMeasureStatuses.projectId, project.id))
        .limit(DASHBOARD_SOURCE_LIMIT + 1),
      // Latest update per obligation, not the entire unbounded history.
      connection
        .select({
          measureId: schema.phaseMeasureUpdates.measureId,
          updateText: schema.phaseMeasureUpdates.updateText,
          createdAt: schema.phaseMeasureUpdates.createdAt,
        })
        .from(schema.phaseMeasureUpdates)
        .where(
          and(
            eq(schema.phaseMeasureUpdates.projectId, project.id),
            sql`${schema.phaseMeasureUpdates.id} = (select u.id from phase_measure_updates u where u.projectId = ${project.id} and u.measureId = ${schema.phaseMeasureUpdates.measureId} order by u.createdAt desc, u.id desc limit 1)`
          )
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1),
    ]);
    return aggregateDashboardPhases(
      project.code,
      measures,
      withinDashboardLimit(statuses),
      withinDashboardLimit(updates)
    );
  },
  async weekly({
    project,
    year,
  }: DashboardLoadContext): Promise<DashboardWeeklyData> {
    const connection = await database();
    const rows = withinDashboardLimit(
      await connection
        .select({
          companyId: schema.weeklySubmissions.companyId,
          companyName: schema.companies.shortName,
          weekNumber: schema.weeklySubmissions.weekNumber,
          status: schema.weeklySubmissions.status,
        })
        .from(schema.weeklySubmissions)
        .leftJoin(
          schema.companies,
          eq(schema.companies.id, schema.weeklySubmissions.companyId)
        )
        .where(
          and(
            eq(schema.weeklySubmissions.projectId, project.id),
            eq(schema.weeklySubmissions.weekYear, year),
            ne(schema.weeklySubmissions.status, "deleted")
          )
        )
        .orderBy(
          asc(schema.weeklySubmissions.weekNumber),
          asc(schema.weeklySubmissions.id)
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    return aggregateDashboardWeekly(rows);
  },
  async monthly({
    project,
    user,
    year,
  }: DashboardLoadContext): Promise<DashboardMonthlyData> {
    const connection = await database();
    // Existing role-aware API; one report per project/month. Guard before related reads.
    const reports = withinDashboardLimit(
      (
        await listMonthlyReports(project.id, year, !canEditMonthly(user.role))
      ).filter(row => canEditMonthly(user.role) || row.status === "finalized"),
      12
    );
    if (!reports.length) return { reports: [] };
    const items = withinDashboardLimit(
      await connection
        .select({
          reportId: schema.monthlyInspectionItems.reportId,
          status: schema.monthlyInspectionItems.status,
          comment: schema.monthlyInspectionItems.comment,
        })
        .from(schema.monthlyInspectionItems)
        .where(
          inArray(
            schema.monthlyInspectionItems.reportId,
            reports.map(row => row.id)
          )
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    return {
      reports: reports.map(report => {
        const summary = monthlySummary(
          items.filter(item => item.reportId === report.id)
        );
        return {
          id: report.id,
          month: report.month,
          status: report.status,
          evaluated: summary.evaluated,
          total: summary.total,
          nc: summary.NC,
          dueAt: report.dueAt,
          updatedAt: report.updatedAt,
        };
      }),
    };
  },
  async kpi({
    project,
    year,
  }: DashboardLoadContext): Promise<DashboardKpiData> {
    const connection = await database();
    const [metrics, contributions] = await Promise.all([
      connection
        .select({
          id: schema.kpiMetrics.id,
          name: schema.kpiMetrics.name,
          nameEn: schema.kpiMetrics.nameEn,
          unit: schema.kpiMetrics.unit,
          category: schema.kpiMetrics.category,
          inputType: schema.kpiMetrics.inputType,
          formulaType: schema.kpiMetrics.formulaType,
        })
        .from(schema.kpiMetrics)
        .where(eq(schema.kpiMetrics.active, 1))
        .orderBy(asc(schema.kpiMetrics.sortOrder), asc(schema.kpiMetrics.id))
        .limit(201),
      connection
        .select({
          id: schema.kpiSubmissions.id,
          companyId: schema.kpiSubmissions.companyId,
          weekNumber: schema.kpiSubmissions.weekNumber,
          status: schema.kpiSubmissions.status,
        })
        .from(schema.kpiSubmissions)
        .where(
          and(
            eq(schema.kpiSubmissions.projectId, project.id),
            eq(schema.kpiSubmissions.weekYear, year),
            inArray(schema.kpiSubmissions.status, ["submitted", "partial"])
          )
        )
        .orderBy(
          asc(schema.kpiSubmissions.weekNumber),
          asc(schema.kpiSubmissions.id)
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1),
    ]);
    withinDashboardLimit(metrics, 200);
    withinDashboardLimit(contributions);
    const values = contributions.length
      ? withinDashboardLimit(
          await connection
            .select({
              submissionId: schema.kpiValues.submissionId,
              metricId: schema.kpiValues.metricId,
              value: schema.kpiValues.value,
            })
            .from(schema.kpiValues)
            .where(
              inArray(
                schema.kpiValues.submissionId,
                contributions.map(row => row.id)
              )
            )
            .orderBy(asc(schema.kpiValues.id))
            .limit(DASHBOARD_KPI_VALUE_LIMIT + 1),
          DASHBOARD_KPI_VALUE_LIMIT
        )
      : [];
    const headers = new Map(contributions.map(row => [row.id, row]));
    const result = aggregateDashboardKpi(
      metrics,
      values.map(value => ({ ...value, ...headers.get(value.submissionId)! }))
    );
    result.submittedWeeks = new Set(
      contributions.map(row => row.weekNumber)
    ).size;
    result.contributionCount = contributions.length;
    return result;
  },
  async waste({
    project,
    year,
  }: DashboardLoadContext): Promise<DashboardWasteData> {
    const connection = await database();
    const { start, end } = yearRange(year);
    const rows = withinDashboardLimit(
      await connection
        .select({
          date: schema.wasteEgars.date,
          quantity: schema.wasteEgars.quantity,
          correctedQuantity: schema.wasteEgars.correctedQuantity,
          destination: schema.wasteEgars.destination,
          lerCode: schema.wasteEgars.lerCode,
          designation: schema.wasteEgars.designation,
        })
        .from(schema.wasteEgars)
        .where(
          and(
            eq(schema.wasteEgars.projectId, project.id),
            gte(schema.wasteEgars.date, start),
            lt(schema.wasteEgars.date, end)
          )
        )
        .orderBy(asc(schema.wasteEgars.date), asc(schema.wasteEgars.id))
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    return aggregateDashboardWaste(rows, year);
  },
  async leed({
    project,
  }: DashboardLoadContext): Promise<DashboardLeedData | null> {
    const connection = await database();
    const certifications = withinDashboardLimit(
      await connection
        .select()
        .from(schema.leedCertifications)
        .where(
          and(
            eq(schema.leedCertifications.projectId, project.id),
            ne(schema.leedCertifications.status, "archived")
          )
        )
        .orderBy(
          desc(schema.leedCertifications.updatedAt),
          desc(schema.leedCertifications.id)
        )
        .limit(101),
      100
    );
    const certification =
      certifications.find(row => row.status === "active") ?? certifications[0];
    if (!certification) return null;
    const credits = withinDashboardLimit(
      await connection
        .select()
        .from(schema.leedCredits)
        .where(eq(schema.leedCredits.certificationId, certification.id))
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    return aggregateDashboardLeed(certification, credits);
  },
  async siteReports({
    project,
    user,
    year,
    asOf,
  }: DashboardLoadContext): Promise<DashboardSiteReportsData> {
    const connection = await database();
    const { start, end } = yearRange(year);
    if (user.role === "ee" && !user.companyId)
      throw new TRPCError({ code: "FORBIDDEN" });
    const companies = withinDashboardLimit(
      await getSiteReportCompanies(
        project.id,
        user.role === "ee" ? user.companyId! : undefined
      )
    );
    const ids = companies.map(row => row.id);
    if (!ids.length) return { total: 0, draft: 0, finalized: 0, reports: [] };
    const rows = withinDashboardLimit(
      await connection
        .select()
        .from(schema.leedSiteReports)
        .where(
          and(
            eq(schema.leedSiteReports.projectId, project.id),
            inArray(schema.leedSiteReports.companyId, ids),
            gte(schema.leedSiteReports.periodStart, start),
            lt(schema.leedSiteReports.periodStart, end)
          )
        )
        .orderBy(
          desc(schema.leedSiteReports.periodStart),
          desc(schema.leedSiteReports.id)
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1)
    );
    const enriched = await enrichSiteReportList(
      rows.filter(row => ids.includes(row.companyId)),
      asOf
    );
    return {
      total: enriched.length,
      draft: enriched.filter(row => row.status === "draft").length,
      finalized: enriched.filter(row => row.status === "finalized").length,
      reports: enriched.map(row => ({
        id: row.id,
        kind: row.type,
        companyName: dashboardText(
          companies.find(company => company.id === row.companyId)?.shortName ??
            `#${row.companyId}`
        ),
        start: row.periodStart,
        end: row.periodEnd,
        status: row.status,
        assessed: row.insight.assessed,
        items: row.insight.totalItems,
        nc: row.insight.activeNC,
        photos: row.insight.photos,
      })),
    };
  },
  async operation({
    project,
    year,
  }: DashboardLoadContext): Promise<DashboardOperationData> {
    const connection = await database();
    const { start, end } = yearRange(year);
    const rows = withinDashboardLimit(
      await connection
        .select({
          metricCode: schema.operationReadings.metricCode,
          unit: schema.operationReadings.unit,
          granularity: schema.operationReadings.granularity,
          value: schema.operationReadings.value,
          measuredAt: schema.operationReadings.measuredAt,
          isDemo: schema.operationReadings.isDemo,
        })
        .from(schema.operationReadings)
        .where(
          and(
            eq(schema.operationReadings.projectId, project.id),
            gte(schema.operationReadings.measuredAt, start),
            lt(schema.operationReadings.measuredAt, end),
            ne(schema.operationReadings.granularity, "quinze_minutos"),
            ne(schema.operationReadings.dataQuality, "invalid")
          )
        )
        .orderBy(
          asc(schema.operationReadings.measuredAt),
          asc(schema.operationReadings.id)
        )
        .limit(DASHBOARD_OPERATION_LIMIT + 1),
      DASHBOARD_OPERATION_LIMIT
    );
    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows) latest.set(row.metricCode, row);
    return {
      metrics: Array.from(latest.values()).map(row => ({
        code: row.metricCode,
        value: numericValue(row.value),
        unit: row.unit,
        measuredAt: row.measuredAt,
        isDemo: row.isDemo,
      })),
      pueSeries: rows
        .filter(
          row =>
            row.metricCode.toLowerCase() === "pue" &&
            numericValue(row.value) !== null
        )
        .map(row => ({
          date: row.measuredAt,
          value: numericValue(row.value)!,
          isDemo: row.isDemo,
        })),
      series: buildDashboardOperationSeries(rows),
      hasDemo: rows.some(row => row.isDemo),
      coverage: null,
    };
  },
  async certifications({
    project,
    user,
    year,
  }: DashboardLoadContext): Promise<DashboardCertificationSummary | null> {
    // Defense in depth; module/documentacao gates are awaited in the router wrapper.
    if (project.code !== "SIN01" || project.active !== 1)
      throw new TRPCError({ code: "FORBIDDEN" });
    if (!["admin", "dono_obra", "pm"].includes(user.role))
      throw new TRPCError({ code: "FORBIDDEN" });
    const workspace = await readSin01Workspace(
      { projectId: project.id, year },
      false
    );
    if (
      workspace.projectId !== project.id ||
      workspace.projectCode !== "SIN01" ||
      workspace.year !== year
    )
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
    return buildDashboardCertificationSummary(workspace);
  },
  async reporting({
    project,
    user,
    year,
    month,
    asOf,
  }: DashboardLoadContext): Promise<DashboardReportingData> {
    if (user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    const result = await loadControlWorkspace({
      projectId: project.id,
      year,
      month,
      asOf,
    });
    const tasks = withinDashboardLimit(
      result.tasks.filter(task => task.projectId === project.id)
    );
    const {
      expected,
      delivered,
      approved,
      late,
      missing,
      pendingReview,
      draft,
      upcoming,
    } = result.summary;
    return {
      expected,
      delivered,
      approved,
      late,
      missing,
      pendingReview,
      draft,
      upcoming,
      tasks: tasks.map(task => ({
        id: task.id,
        kind: task.kind,
        label: dashboardText(task.label),
        company: task.companyName ? dashboardText(task.companyName) : null,
        owner: task.ownerName ? dashboardText(task.ownerName) : null,
        dueAt: task.dueAt,
        status: task.status,
        sourcePath: task.sourcePath,
        period: task.period,
      })),
    };
  },
  async calendar({
    project,
    year,
    asOf,
  }: DashboardLoadContext): Promise<DashboardCalendarData> {
    return loadCalendar(project.id, year, asOf);
  },
  async corporate(
    user: User,
    year: number,
    asOf: number
  ): Promise<DashboardCorporateData> {
    if (!["admin", "dono_obra"].includes(user.role))
      throw new TRPCError({ code: "FORBIDDEN" });
    const connection = await database();
    const [calendar, rows] = await Promise.all([
      loadCalendar(null, year, asOf),
      connection
        .select({
          projectId: schema.standardsAssessments.projectId,
          scopeKey: schema.standardsAssessments.scopeKey,
          standardId: schema.standardsAssessments.standardId,
          requirementId: schema.standardsAssessments.requirementId,
          status: schema.standardsAssessments.status,
        })
        .from(schema.standardsAssessments)
        .where(
          and(
            isNull(schema.standardsAssessments.projectId),
            eq(schema.standardsAssessments.scopeKey, "corporate")
          )
        )
        .limit(DASHBOARD_SOURCE_LIMIT + 1),
    ]);
    withinDashboardLimit(rows);
    const iso = aggregateDashboardIso(rows);
    return { iso, calendar };
  },
};
export type DashboardIntelligenceLoaders = typeof dashboardIntelligenceLoaders;
