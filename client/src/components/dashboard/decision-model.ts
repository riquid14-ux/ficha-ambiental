export type DashboardSubmission = {
  id?: number;
  projectId: number | null;
  companyId: number;
  weekYear: number;
  weekNumber: number;
  status: string;
  companyName?: string;
  updatedAt?: Date | string | null;
};
export type DashboardScope = {
  projectIds: number[];
  year: number;
  companyId?: number;
  weekNumber?: number;
};
export function scopeSubmissions<T extends DashboardSubmission>(
  rows: T[],
  scope: DashboardScope
): T[] {
  const allowed = new Set(scope.projectIds);
  return rows.filter(
    row =>
      row.projectId !== null &&
      allowed.has(Number(row.projectId)) &&
      row.weekYear === scope.year &&
      row.status !== "deleted" &&
      (scope.companyId === undefined || row.companyId === scope.companyId) &&
      (scope.weekNumber === undefined || row.weekNumber === scope.weekNumber)
  );
}
export function submissionSummary(rows: DashboardSubmission[]) {
  const approved = rows.filter(row => row.status === "approved").length;
  const review = rows.filter(
    row => row.status === "submitted" || row.status === "under_review"
  ).length;
  const rejected = rows.filter(row => row.status === "rejected").length;
  const draft = rows.filter(row => row.status === "draft").length;
  const submitted = rows.filter(
    row => row.status !== "draft" && row.status !== "deleted"
  ).length;
  return {
    total: rows.length,
    approved,
    review,
    rejected,
    draft,
    approvalPercent: submitted
      ? Math.round((approved / submitted) * 100)
      : null,
  };
}
export function submissionSeries(rows: DashboardSubmission[]) {
  const grouped = new Map<
    string,
    {
      week: string;
      submitted: number;
      approved: number;
      review: number;
      rejected: number;
    }
  >();
  for (const row of rows) {
    if (row.status === "draft" || row.status === "deleted") continue;
    const week = `${row.weekYear}-S${String(row.weekNumber).padStart(2, "0")}`;
    const point = grouped.get(week) || {
      week,
      submitted: 0,
      approved: 0,
      review: 0,
      rejected: 0,
    };
    point.submitted++;
    if (row.status === "approved") point.approved++;
    if (row.status === "submitted" || row.status === "under_review")
      point.review++;
    if (row.status === "rejected") point.rejected++;
    grouped.set(week, point);
  }
  return Array.from(grouped.values()).sort((a, b) =>
    a.week.localeCompare(b.week)
  );
}
export type PhaseCounts = {
  total?: number;
  concluido?: number;
  concluded?: number;
};
export function phaseTotals(phases: PhaseCounts[]) {
  const total = phases.reduce(
    (sum, phase) => sum + Number(phase.total || 0),
    0
  );
  const completed = phases.reduce(
    (sum, phase) => sum + Number(phase.concluded ?? phase.concluido ?? 0),
    0
  );
  return {
    total,
    completed,
    pending: Math.max(0, total - completed),
    percent: total ? Math.round((completed / total) * 100) : null,
  };
}
export type DecisionEvent = {
  id: number;
  projectId?: number | null;
  nextDate?: number | null;
  status: string;
  active?: number;
  name: string;
  ownerName?: string | null;
  sourceType?: string | null;
  entityToDeliver?: string | null;
  description?: string | null;
  periodicity?: string | null;
};
export function calendarSummary<T extends DecisionEvent>(
  rows: T[],
  now: number
) {
  const active = rows.filter(row => row.active !== 0);
  const pending = active.filter(row => row.status === "pending");
  const dated = pending
    .filter(
      row =>
        row.nextDate !== null &&
        row.nextDate !== undefined &&
        Number.isFinite(Number(row.nextDate)) &&
        Number(row.nextDate) > 0
    )
    .sort((a, b) => Number(a.nextDate) - Number(b.nextDate));
  return {
    dated,
    overdue: dated.filter(row => Number(row.nextDate) < now),
    upcoming: dated.filter(row => Number(row.nextDate) >= now),
    undated: pending.length - dated.length,
    unassigned: pending.filter(row => !row.ownerName?.trim()).length,
    reported: active.filter(row => row.status === "reported").length,
    confirmed: active.filter(row => row.status === "confirmed").length,
  };
}
export function calendarSourcePath(source?: string | null) {
  if (source === "kpi_forecast_event") return "/previsoes-kpi";
  if (
    source === "monitoring_plan" ||
    source === "monitoring_plan_apa" ||
    source === "apa_reporting_cycle"
  )
    return "/planos";
  return "/calendario";
}
export function wasteSummary(
  rows: {
    quantity: string;
    correctedQuantity?: string | null;
    destination?: string | null;
  }[]
) {
  const destinations: Record<string, number> = {
    recycled: 0,
    incinerated: 0,
    landfill: 0,
    unknown: 0,
  };
  let invalid = 0;
  for (const row of rows) {
    const raw = row.correctedQuantity?.trim()
      ? row.correctedQuantity
      : row.quantity;
    const value = raw.trim() ? Number(raw.replace(",", ".")) : NaN;
    if (!Number.isFinite(value) || value < 0) {
      invalid++;
      continue;
    }
    const key =
      row.destination && row.destination in destinations
        ? row.destination
        : "unknown";
    destinations[key] += value;
  }
  return {
    destinations,
    total: Object.values(destinations).reduce((sum, value) => sum + value, 0),
    invalid,
    records: rows.length,
  };
}

export function operationalPueSeries(
  rows: {
    metricCode: string;
    measuredAt: number;
    value: number;
    dataQuality?: string;
    isDemo?: boolean;
  }[],
  year: number
) {
  return rows
    .filter(
      row =>
        row.metricCode === "pue" &&
        row.dataQuality !== "invalid" &&
        Number.isFinite(row.value) &&
        new Date(row.measuredAt).getFullYear() === year
    )
    .slice()
    .sort((a, b) => a.measuredAt - b.measuredAt)
    .map(row => ({
      measuredAt: row.measuredAt,
      value: row.value,
      quality: row.dataQuality || "",
      isDemo: !!row.isDemo,
    }));
}
