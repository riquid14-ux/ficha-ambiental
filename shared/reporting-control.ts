/** Internal reporting deadlines, never statutory/APA compliance. All date math is UTC. */
export const REPORTING_KINDS = [
  "weekly_gc",
  "weekly_kpi",
  "monthly_inspection",
  "waste",
  "custom",
] as const;
export const REPORTING_STATUSES = [
  "missing",
  "late",
  "pending_review",
  "draft",
  "delivered",
  "not_expected",
  "upcoming",
] as const;
export type ReportingKind = (typeof REPORTING_KINDS)[number];
export type ReportingStatus = (typeof REPORTING_STATUSES)[number];
export const DAY_MS = 86_400_000;
export const CONTROL_DEFAULTS_KEY = "reportingControl.defaults.v1";
export interface ControlDefaults {
  weeklyGcDueDay: number;
  weeklyKpiDueDay: number;
  monthlyDueDay: number;
  graceDays: number;
}
export const CONTROL_DEFAULTS: ControlDefaults = {
  weeklyGcDueDay: 1,
  weeklyKpiDueDay: 1,
  monthlyDueDay: 10,
  graceDays: 0,
};
export interface ControlRequirement {
  id: number;
  projectId: number;
  companyId: number | null;
  ownerId: number | null;
  label: string;
  kind: ReportingKind;
  active: boolean;
  dueDay: number;
  graceDays: number;
  cadence: "weekly" | "monthly" | "one_off";
  startAt: number;
  endAt: number | null;
  expectedCount: number;
}
export interface ControlWeek {
  weekNumber: number;
  weekYear: number;
  startAt: number;
  endAt: number;
  key: string;
}
export interface ControlTask {
  id: string;
  projectId: number;
  projectCode: string;
  companyId: number | null;
  companyName: string | null;
  ownerId: number | null;
  ownerName: string | null;
  kind: ReportingKind;
  label: string;
  period: string;
  weekKey: string | null;
  dueAt: number | null;
  graceUntil: number | null;
  submittedAt: number | null;
  collectionAt: number | null;
  status: ReportingStatus;
  deliveredCount: number;
  expectedCount: number;
  approvedCount: number;
  lateDelivery: boolean;
  sourceId: number | null;
  sourcePath: string;
  reason:
    | "configured"
    | "internal_default"
    | "unconfigured"
    | "no_work"
    | "outside_period"
    | "recorded";
}
export interface ControlMetric {
  projectId: number;
  projectCode: string;
  companyId: number;
  companyName: string;
  submissionId: number;
  weekKey: string;
  metricId: number;
  name: string;
  nameEn: string | null;
  value: string | null;
  unit: string;
  recordedAt: number;
  historicalSnapshot: boolean;
}
export interface ControlSummary {
  expected: number;
  delivered: number;
  late: number;
  missing: number;
  pendingReview: number;
  draft: number;
  upcoming: number;
  approved: number;
  wasteCount: number;
  wasteTonnes: number;
  invalidWasteQuantities: number;
}
export interface ControlWorkspace {
  projects: { id: number; code: string; name: string }[];
  companies: {
    id: number;
    name: string;
    projectId: number;
    companyType: string;
  }[];
  owners: {
    id: number;
    name: string;
    projectIds: number[];
    globalAdmin: boolean;
  }[];
  weeks: ControlWeek[];
  tasks: ControlTask[];
  requirements: ControlRequirement[];
  metrics: ControlMetric[];
  defaults: ControlDefaults;
  summary: ControlSummary;
  asOf: number;
  nextProjectCursor: number | null;
  totalProjectsInPage: number;
  sourceLimit: number;
}
export function isoWeekAt(timestamp: number): ControlWeek {
  const date = new Date(timestamp);
  const midnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  const monday = midnight - ((date.getUTCDay() + 6) % 7) * DAY_MS;
  const thursday = new Date(monday + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const firstMonday =
    Date.UTC(year, 0, 4) -
    ((new Date(Date.UTC(year, 0, 4)).getUTCDay() + 6) % 7) * DAY_MS;
  const weekNumber = Math.round((monday - firstMonday) / (7 * DAY_MS)) + 1;
  return {
    weekYear: year,
    weekNumber,
    startAt: monday,
    endAt: monday + 7 * DAY_MS - 1,
    key: `${year}-W${String(weekNumber).padStart(2, "0")}`,
  };
}
export function isoWeekStart(year: number, week: number) {
  return isoWeekAt(Date.UTC(year, 0, 4)).startAt + (week - 1) * 7 * DAY_MS;
}
/** A slot belongs to the month of its ISO Monday, not its Thursday or end date. */
export function controlWeeks(year: number, month: number): ControlWeek[] {
  const start = Date.UTC(year, month - 1, 1),
    end = Date.UTC(year, month, 1);
  let monday = isoWeekAt(start).startAt;
  if (monday < start) monday += 7 * DAY_MS;
  const weeks: ControlWeek[] = [];
  for (; monday < end; monday += 7 * DAY_MS) weeks.push(isoWeekAt(monday));
  return weeks;
}
export function endOfUtcDay(timestamp: number) {
  const date = new Date(timestamp);
  return (
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) -
    1
  );
}
/** dueDay is 1..7 (ISO) in the FOLLOWING week. */
export function weeklyDueAt(week: ControlWeek, dueDay: number) {
  return week.startAt + (7 + dueDay - 1) * DAY_MS + DAY_MS - 1;
}
/** Month-end clamping: a configured day 31 can be February 28/29. */
export function monthlyDueAt(year: number, month: number, dueDay: number) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(dueDay, lastDay) + 1) - 1;
}
export function requirementOverlaps(
  rule: ControlRequirement,
  start: number,
  end: number
) {
  return (
    rule.active &&
    rule.startAt <= end &&
    (rule.endAt === null || rule.endAt >= start)
  );
}
export function classifyControlStatus(input: {
  expected: boolean;
  dueAt: number | null;
  graceDays: number;
  asOf: number;
  deliveredCount: number;
  expectedCount: number;
  pendingReview: boolean;
  draft: boolean;
  periodStarted: boolean;
}): ReportingStatus {
  if (!input.expected)
    return input.deliveredCount > 0 ? "delivered" : "not_expected";
  if (input.deliveredCount >= input.expectedCount)
    return input.pendingReview ? "pending_review" : "delivered";
  if (!input.periodStarted) return "upcoming";
  if (
    input.dueAt !== null &&
    input.asOf > input.dueAt + input.graceDays * DAY_MS
  )
    return "late";
  if (input.draft) return "draft";
  return input.periodStarted ? "missing" : "upcoming";
}
export function summarizeControl(tasks: ControlTask[]): ControlSummary {
  const summary: ControlSummary = {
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
  };
  for (const task of tasks) {
    if (task.reason !== "recorded") {
      if (task.status === "upcoming") {
        summary.upcoming += task.expectedCount;
        continue;
      }
      summary.expected += task.expectedCount;
      summary.delivered += Math.min(task.deliveredCount, task.expectedCount);
      summary.approved += task.approvedCount;
      if (task.status === "late") summary.late++;
      if (task.status === "missing") summary.missing++;
      if (task.status === "pending_review") summary.pendingReview++;
      if (task.status === "draft") summary.draft++;
    }
  }
  return summary;
}
/** RFC4180 with spreadsheet formula-injection defence, including leading whitespace/control chars. */
export function safeCsvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))
    text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function controlTasksCsv(
  tasks: ControlTask[],
  headings = [
    "Project",
    "Company",
    "Kind",
    "Period",
    "Label",
    "Status",
    "Due (UTC)",
    "Submitted (UTC)",
    "Collection (UTC)",
    "Delivered",
    "Expected",
    "Owner",
  ]
) {
  const date = (value: number | null) =>
    value === null ? "" : new Date(value).toISOString();
  return (
    "\uFEFF" +
    [
      headings,
      ...tasks.map(task => [
        task.projectCode,
        task.companyName,
        task.kind,
        task.period,
        task.label,
        task.status,
        date(task.dueAt),
        date(task.submittedAt),
        date(task.collectionAt),
        task.deliveredCount,
        task.expectedCount,
        task.ownerName,
      ]),
    ]
      .map(row => row.map(safeCsvCell).join(","))
      .join("\r\n")
  );
}
