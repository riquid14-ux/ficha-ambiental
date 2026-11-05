import { TRPCError } from "@trpc/server";
import { and, asc, eq, gt, gte, inArray, lte, ne, or } from "drizzle-orm";
import {
  appSettings,
  companies,
  projectCompanies,
  projectUsers,
  projects,
  partnerCompanyProfiles,
  users,
  weeksWithoutWork,
  weeklySubmissions,
  kpiSubmissions,
  kpiSubmissionChanges,
  kpiValues,
  kpiMetrics,
  monthlyInspectionReports,
  monthlyInspectionRevisions,
  reportingRequirements,
  wasteEgars,
  calendarEvents,
} from "../drizzle/schema";
import {
  CONTROL_DEFAULTS_KEY,
  controlWeeks,
  isoWeekStart,
  type ControlMetric,
  type ControlWorkspace,
} from "../shared/reporting-control";
import { getDb } from "./db";
import {
  buildControlTasks,
  parseControlDefaults,
  timestamp,
} from "./reporting-control-helpers";
export const CONTROL_PROJECT_PAGE_SIZE = 12;
export const CONTROL_SOURCE_LIMIT = 4000;
export async function controlDatabase() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Base de dados indisponível / Database unavailable.",
    });
  return db;
}
export function assertWithinLimit<T>(
  rows: T[],
  label: string,
  cap = CONTROL_SOURCE_LIMIT
): T[] {
  if (rows.length > cap)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `${label}: limite excedido; selecione um projeto / limit exceeded; select a project.`,
    });
  return rows;
}
export async function loadControlWorkspace(input: {
  projectId: number | null;
  year: number;
  month: number;
  asOf: number;
  projectCursor?: number;
}): Promise<ControlWorkspace> {
  const db = await controlDatabase();
  const page = await db
    .select()
    .from(projects)
    .where(
      input.projectId !== null
        ? eq(projects.id, input.projectId)
        : and(eq(projects.active, 1), gt(projects.id, input.projectCursor ?? 0))
    )
    .orderBy(asc(projects.id))
    .limit(CONTROL_PROJECT_PAGE_SIZE + 1);
  const nextProjectCursor =
    page.length > CONTROL_PROJECT_PAGE_SIZE
      ? page[CONTROL_PROJECT_PAGE_SIZE - 1].id
      : null;
  const selected = page.slice(0, CONTROL_PROJECT_PAGE_SIZE),
    ids = selected.map(row => row.id);
  const settings = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, CONTROL_DEFAULTS_KEY))
    .limit(1);
  const defaults = parseControlDefaults(settings[0]?.value);
  if (!ids.length)
    return {
      projects: [],
      companies: [],
      owners: [],
      weeks: controlWeeks(input.year, input.month),
      tasks: [],
      requirements: [],
      metrics: [],
      defaults,
      summary: {
        expected: 0,
        delivered: 0,
        late: 0,
        missing: 0,
        pendingReview: 0,
        draft: 0,
        upcoming: 0,
        approved: 0,
        wasteCount: 0,
        wasteTonnes: 0,
        invalidWasteQuantities: 0,
      },
      asOf: input.asOf,
      nextProjectCursor: null,
      totalProjectsInPage: 0,
      sourceLimit: CONTROL_SOURCE_LIMIT,
    };
  const monthStart = Date.UTC(input.year, input.month - 1, 1),
    monthEnd = Date.UTC(input.year, input.month, 1) - 1;
  const weeks = controlWeeks(input.year, input.month),
    weekWhere = or(
      ...weeks.map(week =>
        and(
          eq(kpiSubmissions.weekYear, week.weekYear),
          eq(kpiSubmissions.weekNumber, week.weekNumber)
        )
      )
    );
  const [
    assignmentRows,
    noWorkRows,
    weeklyRows,
    kpiRows,
    monthlyRows,
    wasteRows,
    requirementRows,
    eventRows,
    userRows,
  ] = await Promise.all([
    db
      .select()
      .from(projectCompanies)
      .where(inArray(projectCompanies.projectId, ids))
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(weeksWithoutWork)
      .where(
        and(
          inArray(weeksWithoutWork.projectId, ids),
          or(
            ...weeks.map(week =>
              and(
                eq(weeksWithoutWork.weekYear, week.weekYear),
                eq(weeksWithoutWork.weekNumber, week.weekNumber)
              )
            )
          )
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(weeklySubmissions)
      .where(
        and(
          inArray(weeklySubmissions.projectId, ids),
          ne(weeklySubmissions.status, "deleted"),
          gte(
            weeklySubmissions.weekStartDate,
            new Date(monthStart).toISOString().slice(0, 10)
          ),
          lte(
            weeklySubmissions.weekStartDate,
            new Date(monthEnd).toISOString().slice(0, 10)
          )
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(kpiSubmissions)
      .where(and(inArray(kpiSubmissions.projectId, ids), weekWhere))
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(monthlyInspectionReports)
      .where(
        and(
          inArray(monthlyInspectionReports.projectId, ids),
          eq(monthlyInspectionReports.year, input.year),
          eq(monthlyInspectionReports.month, input.month)
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
    // Submission date is createdAt. Collection date is separate and never a delivery surrogate.
    db
      .select()
      .from(wasteEgars)
      .where(
        and(
          inArray(wasteEgars.projectId, ids),
          gte(wasteEgars.createdAt, new Date(monthStart)),
          lte(wasteEgars.createdAt, new Date(Math.min(monthEnd, input.asOf)))
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(reportingRequirements)
      .where(inArray(reportingRequirements.projectId, ids))
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select()
      .from(calendarEvents)
      .where(
        and(
          inArray(calendarEvents.projectId, ids),
          eq(calendarEvents.active, 1),
          or(
            and(
              gte(calendarEvents.nextDate, monthStart),
              lte(calendarEvents.nextDate, monthEnd)
            ),
            eq(calendarEvents.sourceType, "reporting_control")
          )
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
    db
      .select({
        id: users.id,
        name: users.name,
        fullName: users.fullName,
        role: users.role,
        projectId: projectUsers.projectId,
        companyProjectId: projectCompanies.projectId,
      })
      .from(users)
      .leftJoin(
        projectUsers,
        and(
          eq(projectUsers.userId, users.id),
          inArray(projectUsers.projectId, ids)
        )
      )
      .leftJoin(
        projectCompanies,
        and(
          eq(projectCompanies.companyId, users.companyId),
          inArray(projectCompanies.projectId, ids)
        )
      )
      .where(
        and(
          eq(users.accountStatus, "active"),
          or(
            eq(users.role, "admin"),
            inArray(projectUsers.projectId, ids),
            and(ne(users.role, "pm"), inArray(projectCompanies.projectId, ids))
          )
        )
      )
      .limit(CONTROL_SOURCE_LIMIT + 1),
  ]);
  [
    assignmentRows,
    noWorkRows,
    weeklyRows,
    kpiRows,
    monthlyRows,
    wasteRows,
    requirementRows,
    eventRows,
    userRows,
  ].forEach((rows, index) =>
    assertWithinLimit(rows as unknown[], `source ${index + 1}`)
  );
  const companyIds = Array.from(
    new Set([
      ...assignmentRows.map(row => row.companyId),
      ...wasteRows
        .map(row => row.companyId)
        .filter((id): id is number => id !== null),
    ])
  );
  const [companyRows, partnerRows, changeRows, values, metricRows, revisions] =
    await Promise.all([
      companyIds.length
        ? db
            .select()
            .from(companies)
            .where(inArray(companies.id, companyIds))
            .limit(CONTROL_SOURCE_LIMIT + 1)
        : [],
      companyIds.length
        ? db
            .select()
            .from(partnerCompanyProfiles)
            .where(
              and(
                inArray(partnerCompanyProfiles.companyId, companyIds),
                eq(partnerCompanyProfiles.active, true),
                eq(partnerCompanyProfiles.allowKpi, true)
              )
            )
            .limit(CONTROL_SOURCE_LIMIT + 1)
        : [],
      kpiRows.length
        ? db
            .select()
            .from(kpiSubmissionChanges)
            .where(
              and(
                inArray(
                  kpiSubmissionChanges.submissionId,
                  kpiRows.map(row => row.id)
                ),
                lte(kpiSubmissionChanges.createdAt, new Date(input.asOf))
              )
            )
            .orderBy(asc(kpiSubmissionChanges.id))
            .limit(CONTROL_SOURCE_LIMIT + 1)
        : [],
      kpiRows.length
        ? db
            .select()
            .from(kpiValues)
            .where(
              inArray(
                kpiValues.submissionId,
                kpiRows.map(row => row.id)
              )
            )
            .limit(CONTROL_SOURCE_LIMIT + 1)
        : [],
      db.select().from(kpiMetrics).where(eq(kpiMetrics.active, 1)).limit(201),
      monthlyRows.length
        ? db
            .select({
              reportId: monthlyInspectionRevisions.reportId,
              finalizedAt: monthlyInspectionRevisions.finalizedAt,
            })
            .from(monthlyInspectionRevisions)
            .where(
              and(
                inArray(
                  monthlyInspectionRevisions.reportId,
                  monthlyRows.map(row => row.id)
                ),
                lte(monthlyInspectionRevisions.finalizedAt, input.asOf)
              )
            )
            .orderBy(asc(monthlyInspectionRevisions.finalizedAt))
            .limit(CONTROL_SOURCE_LIMIT + 1)
        : [],
    ]);
  [companyRows, partnerRows, changeRows, values, revisions].forEach(rows =>
    assertWithinLimit(rows as unknown[], "related source")
  );
  assertWithinLimit(metricRows, "KPI metrics", 200);
  const ownerMap = new Map<
    number,
    { id: number; name: string; projectIds: number[]; globalAdmin: boolean }
  >();
  for (const row of userRows) {
    const owner = ownerMap.get(row.id) ?? {
      id: row.id,
      name: row.fullName || row.name || `#${row.id}`,
      projectIds: [],
      globalAdmin: row.role === "admin",
    };
    if (row.projectId !== null && !owner.projectIds.includes(row.projectId))
      owner.projectIds.push(row.projectId);
    if (
      row.role !== "pm" &&
      row.companyProjectId !== null &&
      !owner.projectIds.includes(row.companyProjectId)
    )
      owner.projectIds.push(row.companyProjectId);
    ownerMap.set(row.id, owner);
  }
  const kpis = kpiRows.map(row => {
    const changes = changeRows.filter(
      change =>
        change.submissionId === row.id &&
        ["submitted", "imported", "corrected"].includes(change.action)
    );
    // Older submissions without audit use createdAt only when not drafted or subsequently edited.
    const deliveredAt =
      timestamp(changes[0]?.createdAt) ??
      (timestamp(row.updatedAt) !== null &&
      timestamp(row.updatedAt)! <= input.asOf &&
      ["submitted", "partial"].includes(row.status || "")
        ? timestamp(row.updatedAt)
        : null);
    return { ...row, deliveredAt };
  });
  const monthly = monthlyRows.map(row => ({
    ...row,
    finalizedAt:
      revisions.find(revision => revision.reportId === row.id)?.finalizedAt ??
      (row.finalizedAt !== null && row.finalizedAt <= input.asOf
        ? row.finalizedAt
        : null),
  }));
  const built = buildControlTasks(
    {
      projects: selected,
      companies: companyRows,
      assignments: assignmentRows,
      noWork: noWorkRows,
      weekly: weeklyRows,
      kpi: kpis,
      monthly,
      waste: wasteRows,
      requirements: requirementRows,
      partnerKpiCompanyIds: new Set(partnerRows.map(row => row.companyId)),
      ownerNames: new Map(
        Array.from(ownerMap.values()).map(row => [row.id, row.name])
      ),
      events: eventRows,
    },
    { ...input, defaults }
  );
  const metrics: ControlMetric[] = [];
  // Latest delivered contribution per project/company. Never sum ratios or mix metric units.
  const groups = new Map<string, (typeof kpis)[number]>();
  for (const row of kpis.filter(
    row =>
      ["submitted", "partial"].includes(row.status || "") &&
      row.deliveredAt !== null &&
      row.deliveredAt <= input.asOf
  )) {
    const key = `${row.projectId}:${row.companyId}`,
      prior = groups.get(key);
    if (
      !prior ||
      isoWeekStart(row.weekYear, row.weekNumber) >
        isoWeekStart(prior.weekYear, prior.weekNumber)
    )
      groups.set(key, row);
  }
  for (const row of Array.from(groups.values())) {
    const latestChange = [...changeRows]
      .reverse()
      .find(
        change =>
          change.submissionId === row.id &&
          ["submitted", "imported", "corrected"].includes(change.action)
      );
    let snapshot: { metricId: number; value: string | null }[] | null = null;
    try {
      if (latestChange?.changedValues)
        snapshot = JSON.parse(latestChange.changedValues).current;
    } catch {
      /* honest empty rather than future values */
    }
    const rows = Array.isArray(snapshot)
      ? snapshot
      : (timestamp(row.updatedAt) ?? Infinity) <= input.asOf
        ? values.filter(value => value.submissionId === row.id)
        : [];
    for (const value of rows) {
      const metric = metricRows.find(
        metric => metric.id === Number(value.metricId)
      );
      if (!metric) continue;
      metrics.push({
        projectId: row.projectId,
        projectCode: selected.find(project => project.id === row.projectId)!
          .code,
        companyId: row.companyId,
        companyName:
          companyRows.find(company => company.id === row.companyId)
            ?.shortName || `#${row.companyId}`,
        submissionId: row.id,
        weekKey: `${row.weekYear}-W${String(row.weekNumber).padStart(2, "0")}`,
        metricId: metric.id,
        name: metric.name,
        nameEn: metric.nameEn,
        value: value.value,
        unit: metric.unit,
        recordedAt: timestamp(latestChange?.createdAt) ?? row.deliveredAt!,
        historicalSnapshot: Array.isArray(snapshot),
      });
    }
  }
  // Real calendar deadlines stay separate from GC/monthly/waste delivery sources.
  for (const event of eventRows.filter(
    row =>
      row.sourceType === "reporting_control_manual" &&
      row.projectId !== null &&
      (timestamp(row.createdAt) ?? Infinity) <= input.asOf
  )) {
    const project = selected.find(row => row.id === event.projectId)!;
    const delivered =
      event.lastDeliveredDate !== null && event.lastDeliveredDate <= input.asOf;
    built.tasks.push({
      id: `event:${event.id}`,
      projectId: project.id,
      projectCode: project.code,
      companyId: null,
      companyName: null,
      ownerId: event.ownerId,
      ownerName: event.ownerName,
      kind: "custom",
      label: event.name,
      period: `${input.year}-${String(input.month).padStart(2, "0")}`,
      weekKey: null,
      dueAt: event.nextDate ?? event.firstDate,
      graceUntil: event.nextDate ?? event.firstDate,
      submittedAt: delivered ? event.lastDeliveredDate : null,
      collectionAt: null,
      status: delivered
        ? "delivered"
        : monthStart > input.asOf
          ? "upcoming"
          : (event.nextDate ?? event.firstDate) < input.asOf
            ? "late"
            : "missing",
      deliveredCount: delivered ? 1 : 0,
      expectedCount: 1,
      approvedCount: 0,
      lateDelivery:
        delivered &&
        event.lastDeliveredDate! > (event.nextDate ?? event.firstDate),
      sourceId: event.id,
      sourcePath: "/calendario",
      reason: "configured",
    });
  }
  const { summarizeControl } = await import("../shared/reporting-control");
  const summary = {
    ...summarizeControl(built.tasks),
    wasteCount: built.summary.wasteCount,
    wasteTonnes: built.summary.wasteTonnes,
    invalidWasteQuantities: built.summary.invalidWasteQuantities,
  };
  return {
    projects: selected.map(({ id, code, name }) => ({ id, code, name })),
    companies: assignmentRows.flatMap(row => {
      const company = companyRows.find(company => company.id === row.companyId);
      return company
        ? [
            {
              id: company.id,
              name: company.shortName || company.name,
              projectId: row.projectId,
              companyType: company.companyType,
            },
          ]
        : [];
    }),
    owners: Array.from(ownerMap.values()),
    weeks: built.weeks,
    tasks: built.tasks,
    requirements: requirementRows,
    metrics,
    defaults,
    summary,
    asOf: input.asOf,
    nextProjectCursor,
    totalProjectsInPage: selected.length,
    sourceLimit: CONTROL_SOURCE_LIMIT,
  };
}
