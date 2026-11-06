import type {
  ControlMetric,
  ControlTask,
  ControlWeek,
  ControlWorkspace,
  ReportingKind,
} from "@shared/reporting-control";
import {
  numericValue,
  metricSemantics,
  type ForecastMetric,
} from "@shared/kpi-forecast";

export interface DiagnosticsScope {
  company: string;
  projectCut: string;
  kind: ReportingKind | "all";
  period: string;
}
export interface DiagnosticsMetric extends ForecastMetric {
  aggregation?: "sum" | "average" | "none";
}
export type DeliveryMeasure =
  | "delivered"
  | "approved"
  | "review"
  | "overdue"
  | "pending"
  | "future";
export const DELIVERY_MEASURES: DeliveryMeasure[] = [
  "delivered",
  "approved",
  "review",
  "overdue",
  "pending",
  "future",
];
export interface DiagnosticWeek extends ControlWeek {
  delivered: number;
  approved: number;
  review: number;
  overdue: number;
  pending: number;
  future: number;
  expected: number;
  actions: number;
  tasks: ControlTask[];
}
export interface MetricOption {
  key: string;
  id: number;
  name: string;
  nameEn: string | null;
  unit: string;
  category: string;
  aggregation: "sum" | "average" | "none";
}
export interface MetricPoint extends ControlWeek {
  value: number | null;
  contributors: number;
  expected: number | null;
  invalid: number;
  rows: ControlMetric[];
  future: boolean;
}
const companyMatches = (companyId: number | null, company: string) =>
  company === "all" ||
  (company === "project" ? companyId === null : companyId === Number(company));
export function inDiagnosticsScope(
  row: { projectId: number; companyId: number | null; kind?: ReportingKind },
  scope: DiagnosticsScope
) {
  return (
    companyMatches(row.companyId, scope.company) &&
    (scope.projectCut === "all" ||
      row.projectId === Number(scope.projectCut)) &&
    (!row.kind || scope.kind === "all" || row.kind === scope.kind)
  );
}
/** Defend the UI against future periods even when a caller provides stale statuses. */
export function temporalControlTasks(
  tasks: ControlTask[],
  weeks: ControlWeek[],
  asOf: number
): ControlTask[] {
  const starts = new Map(weeks.map(week => [week.key, week.startAt]));
  return tasks.map(task => {
    const start = task.weekKey
      ? starts.get(task.weekKey)
      : /^\d{4}-\d{2}$/.test(task.period)
        ? Date.UTC(
            Number(task.period.slice(0, 4)),
            Number(task.period.slice(5, 7)) - 1,
            1
          )
        : undefined;
    if (start !== undefined && start > asOf && task.expectedCount > 0) {
      return {
        ...task,
        status: "upcoming",
        deliveredCount: 0,
        approvedCount: 0,
        submittedAt: null,
        lateDelivery: false,
      };
    }
    return task;
  });
}
export function isDiagnosticAction(task: ControlTask) {
  return (
    task.expectedCount > 0 &&
    task.status !== "upcoming" &&
    task.status !== "not_expected" &&
    ["missing", "late", "draft", "pending_review"].includes(task.status)
  );
}
function weekCounts(week: ControlWeek, tasks: ControlTask[]): DiagnosticWeek {
  const result: DiagnosticWeek = {
    ...week,
    delivered: 0,
    approved: 0,
    review: 0,
    overdue: 0,
    pending: 0,
    future: 0,
    expected: 0,
    actions: 0,
    tasks,
  };
  for (const task of tasks) {
    if (
      task.reason === "recorded" ||
      task.expectedCount <= 0 ||
      task.status === "not_expected"
    )
      continue;
    const expected = Math.max(0, task.expectedCount);
    if (task.status === "upcoming") {
      result.future += expected;
      continue;
    }
    const delivered = Math.min(expected, Math.max(0, task.deliveredCount));
    result.expected += expected;
    result.delivered += delivered;
    // Approval is a distinct GC decision, not an alias for delivery or KPI submission.
    if (task.kind === "weekly_gc")
      result.approved += Math.min(delivered, Math.max(0, task.approvedCount));
    if (task.status === "pending_review") result.review += delivered;
    if (task.status === "late") result.overdue += expected - delivered;
    else result.pending += expected - delivered;
    if (isDiagnosticAction(task)) result.actions++;
  }
  return result;
}
/** All comparable weeks stay visible; period selects the decision/queue rather than deleting chart context. */
export function buildControlDiagnostics(
  workspace: ControlWorkspace,
  scope: DiagnosticsScope
) {
  const all = temporalControlTasks(
    workspace.tasks,
    workspace.weeks,
    workspace.asOf
  ).filter(task => inDiagnosticsScope(task, scope));
  const weeks = workspace.weeks.map(week =>
    weekCounts(
      week,
      all.filter(task => task.weekKey === week.key)
    )
  );
  const companies = new Map<
    string,
    {
      key: string;
      projectId: number;
      projectCode: string;
      companyId: number | null;
      name: string;
      weeks: DiagnosticWeek[];
    }
  >();
  for (const task of all.filter(task => task.weekKey)) {
    const key = `${task.projectId}:${task.companyId ?? "project"}`;
    if (!companies.has(key))
      companies.set(key, {
        key,
        projectId: task.projectId,
        projectCode: task.projectCode,
        companyId: task.companyId,
        name: task.companyName ?? "",
        weeks: workspace.weeks.map(week =>
          weekCounts(
            week,
            all.filter(
              row =>
                row.projectId === task.projectId &&
                row.companyId === task.companyId &&
                row.weekKey === week.key
            )
          )
        ),
      });
  }
  const current = all.filter(
    task => scope.period === "all" || task.period === scope.period
  );
  const priorities = current.filter(isDiagnosticAction).sort((a, b) => {
    const priority = { late: 0, draft: 1, pending_review: 2, missing: 3 };
    return (
      priority[a.status as keyof typeof priority] -
        priority[b.status as keyof typeof priority] ||
      (a.graceUntil ?? a.dueAt ?? Infinity) -
        (b.graceUntil ?? b.dueAt ?? Infinity)
    );
  });
  return {
    weeks,
    companies: Array.from(companies.values()).sort(
      (a, b) =>
        b.weeks.reduce((n, w) => n + w.actions, 0) -
        a.weeks.reduce((n, w) => n + w.actions, 0)
    ),
    priorities,
    current,
  };
}
/** Cross-company snapshots mirror the existing dashboard semantics; never a temporal workforce total. */
export function diagnosticAggregation(
  metric: DiagnosticsMetric
): MetricOption["aggregation"] {
  if (
    !metric.unit.trim() ||
    metric.formulaType ||
    ["calculated", "formula"].includes(metric.inputType ?? "") ||
    /[/%]|\b(ratio|indice|index|intensity|intensidade)\b/i.test(metric.unit)
  )
    return "none";
  if (metric.aggregation) return metric.aggregation;
  const unit = metric.unit
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (/^(°?c|°?f|kelvin|k|db(?:\(a\))?)$/.test(unit)) return "average";
  if (
    /^(pessoas|persons|people|workers|trabalhadores|n[.º°o]*|numero|number|count|counts|un|unid\.?|unidades|units|#|incidentes|incidents)$/.test(
      unit
    )
  )
    return "sum";
  const aggregation = metricSemantics(metric).aggregation;
  return aggregation === "exclude" ? "none" : aggregation;
}
export function diagnosticsMetrics(
  workspace: ControlWorkspace,
  scope: DiagnosticsScope
) {
  if (scope.kind !== "all" && scope.kind !== "weekly_kpi") return [];
  const weeks = new Map(workspace.weeks.map(week => [week.key, week]));
  return workspace.metrics.filter(
    row =>
      inDiagnosticsScope(row, scope) &&
      row.recordedAt <= workspace.asOf &&
      (weeks.get(row.weekKey)?.startAt ?? Infinity) <= workspace.asOf
  );
}
export function metricOptions(
  rows: ControlMetric[],
  catalog: DiagnosticsMetric[]
): MetricOption[] {
  const options = new Map<string, MetricOption>();
  for (const row of rows) {
    const key = JSON.stringify([row.metricId, row.unit.trim()]);
    const metadata = catalog.find(
      item => item.id === row.metricId && item.unit.trim() === row.unit.trim()
    );
    options.set(key, {
      key,
      id: row.metricId,
      name: row.name,
      nameEn: row.nameEn,
      unit: row.unit.trim(),
      category: metadata?.category ?? "",
      aggregation: metadata ? diagnosticAggregation(metadata) : "none",
    });
  }
  // Known catalogue metrics remain selectable when no value was delivered; no hard-coded metric IDs.
  for (const metric of catalog.filter(row =>
    ["water", "energy", "workforce", "incidents"].includes(row.category)
  )) {
    const key = JSON.stringify([metric.id, metric.unit.trim()]);
    if (!options.has(key))
      options.set(key, {
        key,
        id: metric.id,
        name: metric.name,
        nameEn: metric.nameEn ?? null,
        unit: metric.unit.trim(),
        category: metric.category,
        aggregation: diagnosticAggregation(metric),
      });
  }
  const order = ["water", "energy", "workforce", "incidents"];
  return Array.from(options.values()).sort(
    (a, b) =>
      (order.indexOf(a.category) < 0 ? 4 : order.indexOf(a.category)) -
        (order.indexOf(b.category) < 0 ? 4 : order.indexOf(b.category)) ||
      a.id - b.id ||
      a.unit.localeCompare(b.unit)
  );
}
function uniqueMetricRows(rows: ControlMetric[]) {
  const unique = new Map<string, ControlMetric>();
  for (const row of rows) {
    const key = `${row.projectId}:${row.companyId}`;
    const previous = unique.get(key);
    if (
      !previous ||
      row.recordedAt > previous.recordedAt ||
      (row.recordedAt === previous.recordedAt &&
        row.submissionId > previous.submissionId)
    )
      unique.set(key, row);
  }
  return Array.from(unique.values());
}
function aggregate(rows: ControlMetric[], option: MetricOption): number | null {
  const values = rows
    .map(row => numericValue(row.value))
    .filter((value): value is number => value !== null);
  if (!values.length || !option.unit || option.aggregation === "none")
    return null;
  return (
    values.reduce((sum, value) => sum + value, 0) /
    (option.aggregation === "average" ? values.length : 1)
  );
}
export function buildMetricPoints(
  workspace: ControlWorkspace,
  scope: DiagnosticsScope,
  option: MetricOption
): MetricPoint[] {
  const rows = diagnosticsMetrics(workspace, scope).filter(
    row => row.metricId === option.id && row.unit.trim() === option.unit
  );
  const tasks = temporalControlTasks(
    workspace.tasks,
    workspace.weeks,
    workspace.asOf
  );
  return workspace.weeks.map(week => {
    const samples = uniqueMetricRows(
      rows.filter(row => row.weekKey === week.key)
    );
    const expectedRows = tasks.filter(
      task =>
        task.weekKey === week.key &&
        task.kind === "weekly_kpi" &&
        task.expectedCount > 0 &&
        task.status !== "not_expected" &&
        inDiagnosticsScope(task, { ...scope, kind: "weekly_kpi" })
    );
    const expected = expectedRows.length
      ? new Set(expectedRows.map(task => `${task.projectId}:${task.companyId}`))
          .size
      : null;
    return {
      ...week,
      value: aggregate(samples, option),
      rows: samples,
      contributors: samples.filter(row => numericValue(row.value) !== null)
        .length,
      invalid: samples.filter(row => numericValue(row.value) === null).length,
      expected,
      future: week.startAt > workspace.asOf,
    };
  });
}
export interface MetricComparison {
  previous: MetricPoint;
  current: MetricPoint;
  previousValue: number;
  currentValue: number;
  delta: number;
  percent: number | null;
  contributors: number;
}
/** Compare only identical company/project contributors, without claiming a cause or prediction. */
export function compareMetricPoints(
  points: MetricPoint[],
  option: MetricOption,
  period: string
): MetricComparison | null {
  const available = points.filter(
    point => !point.future && point.value !== null
  );
  const current =
    period === "all"
      ? available.at(-1)
      : available.find(point => point.key === period);
  if (!current) return null;
  const previous = points
    .filter(point => point.startAt < current.startAt && !point.future)
    .at(-1);
  if (!previous || previous.value === null) return null;
  const valid = (point: MetricPoint) =>
    new Map(
      point.rows
        .filter(row => numericValue(row.value) !== null)
        .map(row => [`${row.projectId}:${row.companyId}`, row])
    );
  const currentRows = valid(current),
    previousRows = valid(previous);
  const keys = Array.from(currentRows.keys()).filter(key =>
    previousRows.has(key)
  );
  const currentValue = aggregate(
    keys.map(key => currentRows.get(key)!),
    option
  );
  const previousValue = aggregate(
    keys.map(key => previousRows.get(key)!),
    option
  );
  if (currentValue === null || previousValue === null) return null;
  const delta = currentValue - previousValue;
  return {
    current,
    previous,
    currentValue,
    previousValue,
    delta,
    percent:
      previousValue === 0 ? null : (delta / Math.abs(previousValue)) * 100,
    contributors: keys.length,
  };
}
export function taskMatchesWeekMeasure(
  task: ControlTask,
  weekKey: string,
  measure?: DeliveryMeasure
) {
  if (task.weekKey !== weekKey) return false;
  if (!measure) return true;
  if (measure === "future")
    return task.status === "upcoming" && task.expectedCount > 0;
  if (
    task.status === "upcoming" ||
    task.expectedCount <= 0 ||
    task.status === "not_expected"
  )
    return false;
  if (measure === "approved")
    return task.kind === "weekly_gc" && task.approvedCount > 0;
  if (measure === "delivered") return task.deliveredCount > 0;
  if (measure === "review") return task.status === "pending_review";
  if (measure === "overdue")
    return task.status === "late" && task.deliveredCount < task.expectedCount;
  return task.status !== "late" && task.deliveredCount < task.expectedCount;
}
