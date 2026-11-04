import type {
  Company,
  KpiSubmission,
  MonthlyInspectionReport,
  Project,
  ProjectCompany,
  WeeklySubmission,
  WeekWithoutWork,
  WasteEgar,
  CalendarEvent,
} from "../drizzle/schema";
import {
  CONTROL_DEFAULTS,
  DAY_MS,
  classifyControlStatus,
  controlWeeks,
  isoWeekStart,
  monthlyDueAt,
  requirementOverlaps,
  summarizeControl,
  weeklyDueAt,
  type ControlDefaults,
  type ControlRequirement,
  type ControlTask,
} from "../shared/reporting-control";
export const CONTROL_ACTIVATION_AT = Date.UTC(2026, 10, 1);
export function timestamp(value: Date | number | string | null | undefined) {
  return value == null
    ? null
    : value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : new Date(value).getTime();
}
export function parseControlDefaults(
  raw: string | null | undefined
): ControlDefaults {
  try {
    const value = JSON.parse(raw || "{}");
    return {
      weeklyGcDueDay: validDay(
        value.weeklyGcDueDay,
        7,
        CONTROL_DEFAULTS.weeklyGcDueDay
      ),
      weeklyKpiDueDay: validDay(
        value.weeklyKpiDueDay,
        7,
        CONTROL_DEFAULTS.weeklyKpiDueDay
      ),
      monthlyDueDay: validDay(
        value.monthlyDueDay,
        31,
        CONTROL_DEFAULTS.monthlyDueDay
      ),
      graceDays:
        Number.isInteger(value.graceDays) &&
        value.graceDays >= 0 &&
        value.graceDays <= 60
          ? value.graceDays
          : 0,
    };
  } catch {
    return { ...CONTROL_DEFAULTS };
  }
}
function validDay(value: unknown, max: number, fallback: number) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= max
    ? value
    : fallback;
}
export function projectModuleEnabled(
  project: Pick<Project, "enabledModules">,
  module: string
) {
  try {
    const parsed = JSON.parse(project.enabledModules);
    return Array.isArray(parsed) && parsed.includes(module);
  } catch {
    return ["ficha", "kpi", "residuos", "calendar"].includes(module);
  }
}
export function companyActiveInWeek(
  assignment: ProjectCompany,
  startAt: number,
  endAt: number
) {
  const start =
    assignment.startYear && assignment.startWeek
      ? isoWeekStart(assignment.startYear, assignment.startWeek)
      : (timestamp(assignment.createdAt) ?? CONTROL_ACTIVATION_AT);
  const end =
    assignment.endYear && assignment.endWeek
      ? isoWeekStart(assignment.endYear, assignment.endWeek) + 7 * DAY_MS - 1
      : Infinity;
  // bufferWeeks is an access/import buffer, NOT an extra expected-work period.
  return start <= endAt && end >= startAt;
}
export interface ControlSources {
  projects: Project[];
  companies: Company[];
  assignments: ProjectCompany[];
  noWork: WeekWithoutWork[];
  weekly: WeeklySubmission[];
  kpi: (KpiSubmission & { deliveredAt?: number | null })[];
  monthly: MonthlyInspectionReport[];
  waste: WasteEgar[];
  requirements: ControlRequirement[];
  partnerKpiCompanyIds: Set<number>;
  ownerNames: Map<number, string>;
  events: CalendarEvent[];
}
export function buildControlTasks(
  source: ControlSources,
  input: {
    year: number;
    month: number;
    asOf: number;
    defaults: ControlDefaults;
  }
) {
  const weeks = controlWeeks(input.year, input.month),
    tasks: ControlTask[] = [];
  const monthStart = Date.UTC(input.year, input.month - 1, 1),
    monthEnd = Date.UTC(input.year, input.month, 1) - 1;
  const asOf = input.asOf;
  function add(
    project: Project,
    company: Company | null,
    options: Partial<ControlTask> &
      Pick<ControlTask, "id" | "kind" | "label" | "period" | "reason">,
    pendingReview = false,
    draft = false,
    started = true,
    graceDays = 0
  ) {
    const expectedCount = options.expectedCount ?? 1,
      deliveredCount = options.deliveredCount ?? 0,
      dueAt = options.dueAt ?? null;
    const ownerId = options.ownerId ?? null;
    const { id, kind, label, period, reason, ...overrides } = options;
    const task: ControlTask = {
      id: options.id,
      projectId: project.id,
      projectCode: project.code,
      companyId: company?.id ?? null,
      companyName: company?.shortName || company?.name || null,
      ownerId,
      ownerName:
        ownerId === null ? null : source.ownerNames.get(ownerId) || null,
      kind: options.kind,
      label: options.label,
      period: options.period,
      weekKey: null,
      dueAt,
      graceUntil: dueAt === null ? null : dueAt + graceDays * DAY_MS,
      submittedAt: null,
      collectionAt: null,
      deliveredCount,
      expectedCount,
      approvedCount: 0,
      lateDelivery: false,
      sourceId: null,
      sourcePath:
        options.kind === "weekly_gc"
          ? "/ficha"
          : options.kind === "weekly_kpi"
            ? "/kpi"
            : options.kind === "monthly_inspection"
              ? "/relatorio-mensal"
              : options.kind === "waste"
                ? "/residuos"
                : "/calendario",
      status: classifyControlStatus({
        expected: expectedCount > 0,
        dueAt,
        graceDays,
        asOf,
        deliveredCount,
        expectedCount,
        pendingReview,
        draft,
        periodStarted: started,
      }),
      reason,
      ...overrides,
    };
    task.lateDelivery =
      task.submittedAt !== null &&
      task.graceUntil !== null &&
      task.submittedAt > task.graceUntil;
    tasks.push(task);
  }
  for (const project of source.projects) {
    const projectRules = source.requirements.filter(
      rule => rule.projectId === project.id && rule.active
    );
    const assignments = source.assignments.filter(
      row => row.projectId === project.id
    );
    const companies = source.companies.filter(
      company =>
        company.active === 1 &&
        assignments.some(row => row.companyId === company.id)
    );
    for (const company of companies)
      for (const week of weeks)
        for (const kind of ["weekly_gc", "weekly_kpi"] as const) {
          if (
            kind === "weekly_gc"
              ? company.companyType !== "ee" ||
                !projectModuleEnabled(project, "ficha")
              : !projectModuleEnabled(project, "kpi") ||
                !(
                  company.companyType === "ee" ||
                  (company.companyType === "ee_partner" &&
                    source.partnerKpiCompanyIds.has(company.id))
                )
          )
            continue;
          const inPeriod = assignments.some(
            row =>
              row.companyId === company.id &&
              companyActiveInWeek(row, week.startAt, week.endAt)
          );
          const noWork = source.noWork.some(
            row =>
              row.projectId === project.id &&
              row.weekYear === week.weekYear &&
              row.weekNumber === week.weekNumber
          );
          const rule = projectRules
            .filter(
              row =>
                row.kind === kind &&
                (row.companyId === null || row.companyId === company.id) &&
                requirementOverlaps(row, week.startAt, week.endAt)
            )
            .sort(
              (a, b) =>
                Number(b.companyId !== null) - Number(a.companyId !== null) ||
                b.id - a.id
            )[0];
          const dueDay =
            rule?.dueDay ??
            (kind === "weekly_gc"
              ? input.defaults.weeklyGcDueDay
              : input.defaults.weeklyKpiDueDay);
          const grace = rule?.graceDays ?? input.defaults.graceDays;
          const records =
            kind === "weekly_gc"
              ? source.weekly.filter(
                  row =>
                    row.projectId === project.id &&
                    row.companyId === company.id &&
                    row.weekYear === week.weekYear &&
                    row.weekNumber === week.weekNumber &&
                    row.status !== "deleted" &&
                    (timestamp(row.createdAt) ?? Infinity) <= asOf
                )
              : source.kpi.filter(
                  row =>
                    row.projectId === project.id &&
                    row.companyId === company.id &&
                    row.weekYear === week.weekYear &&
                    row.weekNumber === week.weekNumber &&
                    (timestamp(row.createdAt) ?? Infinity) <= asOf
                );
          const delivered = records.filter(row =>
            kind === "weekly_gc"
              ? (row as WeeklySubmission).submittedAt !== null &&
                (row as WeeklySubmission).submittedAt! <= asOf &&
                ["submitted", "under_review", "approved"].includes(
                  row.status || ""
                )
              : ["submitted", "partial"].includes(row.status || "") &&
                ((row as KpiSubmission & { deliveredAt?: number | null })
                  .deliveredAt ?? Infinity) <= asOf
          );
          const latest = [...delivered].sort(
            (a, b) =>
              (timestamp(b.updatedAt) || 0) - (timestamp(a.updatedAt) || 0)
          )[0];
          const deliveryAt = latest
            ? kind === "weekly_gc"
              ? (latest as WeeklySubmission).submittedAt
              : ((latest as KpiSubmission & { deliveredAt?: number | null })
                  .deliveredAt ?? null)
            : null;
          const approved = delivered.filter(
            row =>
              row.status === "approved" &&
              ((row as WeeklySubmission).reviewedAt ?? Infinity) <= asOf
          ).length;
          const expected = inPeriod && !noWork;
          add(
            project,
            company,
            {
              id: `${project.id}:${company.id}:${kind}:${week.key}`,
              kind,
              label: rule?.label ?? (kind === "weekly_gc" ? "GC" : "KPI"),
              period: week.key,
              weekKey: week.key,
              dueAt: weeklyDueAt(week, dueDay),
              ownerId: rule?.ownerId ?? null,
              expectedCount: expected ? 1 : 0,
              deliveredCount: delivered.length > 0 ? 1 : 0,
              approvedCount: approved > 0 ? 1 : 0,
              sourceId: latest?.id ?? records[0]?.id ?? null,
              submittedAt: deliveryAt,
              reason: noWork
                ? "no_work"
                : !inPeriod
                  ? "outside_period"
                  : rule
                    ? "configured"
                    : "internal_default",
            },
            kind === "weekly_gc" && delivered.length > 0 && approved === 0,
            records.some(
              row =>
                row.status === "draft" ||
                row.status === "rejected" ||
                (delivered.length === 0 &&
                  kind === "weekly_gc" &&
                  (row as WeeklySubmission).submittedAt !== null &&
                  (row as WeeklySubmission).submittedAt! > asOf)
            ),
            week.startAt <= asOf,
            grace
          );
        }
    if (projectModuleEnabled(project, "ficha")) {
      const report = source.monthly.find(
        row =>
          row.projectId === project.id &&
          row.year === input.year &&
          row.month === input.month &&
          row.createdAt <= asOf
      );
      const rule = projectRules
        .filter(
          row =>
            row.kind === "monthly_inspection" &&
            requirementOverlaps(row, monthStart, monthEnd)
        )
        .sort((a, b) => b.id - a.id)[0];
      // One monthly form per enabled project from activation, never retroactive legal claims.
      const expected =
        !!rule ||
        (monthStart >= CONTROL_ACTIVATION_AT &&
          (timestamp(project.createdAt) ?? Infinity) <= monthEnd) ||
        !!report;
      const delivered =
        report?.finalizedAt != null && report.finalizedAt <= asOf;
      add(
        project,
        null,
        {
          id: `${project.id}:monthly:${input.year}-${input.month}`,
          kind: "monthly_inspection",
          label: rule?.label ?? "monthly_inspection",
          period: `${input.year}-${String(input.month).padStart(2, "0")}`,
          expectedCount: expected ? 1 : 0,
          dueAt:
            (rule
              ? monthlyDueAt(input.year, input.month, rule.dueDay)
              : report?.dueAt) ??
            (expected
              ? monthlyDueAt(
                  input.year,
                  input.month,
                  rule?.dueDay ?? input.defaults.monthlyDueDay
                )
              : null),
          deliveredCount: delivered ? 1 : 0,
          submittedAt: delivered ? report!.finalizedAt : null,
          approvedCount: 0,
          sourceId: report?.id ?? null,
          ownerId: rule?.ownerId ?? report?.ownerId ?? null,
          reason: rule
            ? "configured"
            : expected
              ? "internal_default"
              : "unconfigured",
        },
        false,
        !!report && !delivered,
        monthStart <= asOf,
        rule?.graceDays ?? input.defaults.graceDays
      );
    }
    const waste = source.waste.filter(
      row =>
        row.projectId === project.id &&
        (timestamp(row.createdAt) ?? Infinity) >= monthStart &&
        (timestamp(row.createdAt) ?? Infinity) <= Math.min(monthEnd, asOf)
    );
    for (const record of waste)
      add(
        project,
        source.companies.find(row => row.id === record.companyId) || null,
        {
          id: `waste:${record.id}`,
          kind: "waste",
          label: record.egarId || `e-GAR #${record.id}`,
          period: `${input.year}-${String(input.month).padStart(2, "0")}`,
          dueAt: null,
          expectedCount: 0,
          deliveredCount: 1,
          submittedAt: timestamp(record.createdAt),
          collectionAt: record.date,
          sourceId: record.id,
          reason: "recorded",
        }
      );
    if (
      projectModuleEnabled(project, "residuos") &&
      !projectRules.some(
        row =>
          row.kind === "waste" && requirementOverlaps(row, monthStart, monthEnd)
      )
    )
      add(project, null, {
        id: `${project.id}:waste:unconfigured`,
        kind: "waste",
        label: "waste",
        period: `${input.year}-${String(input.month).padStart(2, "0")}`,
        dueAt: null,
        expectedCount: 0,
        reason: "unconfigured",
      });
    for (const rule of projectRules.filter(
      row =>
        ["waste", "custom"].includes(row.kind) &&
        requirementOverlaps(row, monthStart, monthEnd)
    )) {
      const slots =
        rule.cadence === "weekly"
          ? weeks
              .filter(week =>
                requirementOverlaps(rule, week.startAt, week.endAt)
              )
              .map(week => ({
                period: week.key,
                start: week.startAt,
                end: week.endAt,
                due: weeklyDueAt(week, rule.dueDay),
                key: week.key,
              }))
          : [
              {
                period: `${input.year}-${String(input.month).padStart(2, "0")}`,
                start: monthStart,
                end: monthEnd,
                due:
                  rule.cadence === "one_off"
                    ? rule.startAt
                    : monthlyDueAt(input.year, input.month, rule.dueDay),
                key: null,
              },
            ];
      if (
        rule.cadence === "one_off" &&
        (rule.startAt < monthStart || rule.startAt > monthEnd)
      )
        continue;
      for (const slot of slots) {
        const rows =
          rule.kind === "waste"
            ? waste.filter(
                row =>
                  (rule.companyId === null ||
                    row.companyId === rule.companyId) &&
                  (timestamp(row.createdAt) ?? 0) >=
                    Math.max(slot.start, rule.startAt) &&
                  (timestamp(row.createdAt) ?? Infinity) <=
                    Math.min(slot.end, rule.endAt ?? Infinity)
              )
            : [];
        const event = source.events.find(
          event =>
            event.sourceType === "reporting_control" &&
            event.sourceId === rule.id
        );
        const eventDelivered =
          rule.kind === "custom" &&
          event?.lastDeliveredDate != null &&
          event.lastDeliveredDate <= asOf;
        const last = [...rows].sort(
          (a, b) =>
            (timestamp(b.createdAt) || 0) - (timestamp(a.createdAt) || 0)
        )[0];
        add(
          project,
          source.companies.find(row => row.id === rule.companyId) || null,
          {
            id: `requirement:${rule.id}:${slot.period}`,
            kind: rule.kind,
            label: rule.label,
            period: slot.period,
            weekKey: slot.key,
            dueAt: slot.due,
            ownerId: rule.ownerId,
            expectedCount: rule.expectedCount,
            deliveredCount:
              rule.kind === "waste" ? rows.length : eventDelivered ? 1 : 0,
            submittedAt: last
              ? timestamp(last.createdAt)
              : eventDelivered
                ? event!.lastDeliveredDate
                : null,
            sourceId: event?.id ?? last?.id ?? null,
            reason: "configured",
          },
          false,
          false,
          slot.start <= asOf,
          rule.graceDays
        );
      }
    }
  }
  const summary = summarizeControl(tasks);
  for (const row of source.waste.filter(
    row =>
      (timestamp(row.createdAt) ?? Infinity) >= monthStart &&
      (timestamp(row.createdAt) ?? Infinity) <= Math.min(monthEnd, asOf)
  )) {
    summary.wasteCount++;
    const quantity = Number(
      (row.correctedQuantity ?? row.quantity).trim().replace(",", ".")
    );
    if (Number.isFinite(quantity) && quantity >= 0)
      summary.wasteTonnes += quantity;
    else summary.invalidWasteQuantities++;
  }
  return { weeks, tasks, summary };
}
