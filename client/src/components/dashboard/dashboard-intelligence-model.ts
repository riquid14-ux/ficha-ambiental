import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
  DashboardSource,
  DashboardSourceState,
  DashboardKpiData,
  DashboardReportingTask,
} from "@shared/dashboard-intelligence";

export const SOURCE_LABELS: Record<DashboardSourceState, string> = {
  empty: "Sem registos",
  ready: "Fonte disponível",
  limited: "Âmbito limitado",
  disabled: "Não aplicável",
  restricted: "Acesso restrito",
  unavailable: "Fonte indisponível",
};
export const STATUS_LABELS: Record<string, string> = {
  approved: "Aprovado",
  delivered: "Entregue",
  finalized: "Finalizado",
  review: "Em revisão",
  pending_review: "Em revisão",
  submitted: "Submetido",
  late: "Em atraso",
  overdue: "Em atraso",
  missing: "Por entregar",
  draft: "Rascunho",
  upcoming: "Próximo prazo",
  not_expected: "Não previsto",
  not_configured: "Sem configuração",
  rejected: "Rejeitado",
  completed: "Concluído",
  done: "Concluído",
  bloqueado: "Bloqueado",
  em_validacao: "Em validação",
  em_curso: "Em curso",
  nao_iniciado: "Não iniciado",
  concluido: "Concluído",
  pending: "Pendente",
  in_progress: "Em curso",
  unknown: "Estado por confirmar",
};
export const DESTINATION_LABELS: Record<string, string> = {
  recycled: "Reciclagem declarada",
  incinerated: "Incineração",
  landfill: "Aterro",
  unknown: "Destino por identificar",
  recovery: "Valorização declarada",
  reuse: "Reutilização declarada",
};
export const SOURCE_KEYS = [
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
export function readable<T>(source: DashboardSource<T>): T | null {
  return source.state === "ready" || source.state === "limited"
    ? source.data
    : null;
}
export function nullableSum(
  values: (number | null | undefined)[]
): number | null {
  const valid = values.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value)
  );
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) : null;
}
export function percent(value: number, total: number): number | null {
  return total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : null;
}
export function phaseSummary(project: DashboardProjectSnapshot) {
  const data = readable(project.phases);
  return data
    ? {
        total: nullableSum(data.rows.map(row => row.total)) ?? 0,
        completed: nullableSum(data.rows.map(row => row.completed)) ?? 0,
        pending: nullableSum(data.rows.map(row => row.pending)) ?? 0,
      }
    : null;
}
const closed = new Set([
  "approved",
  "delivered",
  "finalized",
  "completed",
  "done",
  "not_expected",
  "not_configured",
  "concluido",
]);
export function pendingTasks(project: DashboardProjectSnapshot) {
  return (readable(project.reporting)?.tasks ?? []).filter(
    task => !closed.has(task.status)
  );
}
export function portfolioSummary(projects: DashboardProjectSnapshot[]) {
  const reporting = projects.map(project => readable(project.reporting));
  const phases = projects.map(phaseSummary);
  return {
    delivered: nullableSum(reporting.map(data => data?.delivered)),
    expected: nullableSum(reporting.map(data => data?.expected)),
    phasePending: nullableSum(phases.map(data => data?.pending)),
    phaseTotal: nullableSum(phases.map(data => data?.total)),
    tonnes: nullableSum(
      projects.map(project => readable(project.waste)?.tonnes)
    ),
    reportingSources: reporting.filter(Boolean).length,
    phaseSources: phases.filter(Boolean).length,
    wasteSources: projects.filter(project => readable(project.waste)).length,
  };
}
export type ProjectFilter = "all" | "pending" | "unavailable";
export function filterProjects(
  projects: DashboardProjectSnapshot[],
  filter: ProjectFilter
) {
  return projects.filter(
    project =>
      filter === "all" ||
      (filter === "pending"
        ? pendingTasks(project).length > 0 ||
          (phaseSummary(project)?.pending ?? 0) > 0
        : SOURCE_KEYS.some(
            key =>
              project[key].state === "unavailable" ||
              project[key].state === "empty" ||
              ((project[key].state === "ready" ||
                project[key].state === "limited") &&
                project[key].data === null)
          ))
  );
}
export function reportingMix(projects: DashboardProjectSnapshot[]) {
  const buckets = new Map<string, number>();
  for (const project of projects)
    for (const task of readable(project.reporting)?.tasks ?? [])
      buckets.set(task.status, (buckets.get(task.status) ?? 0) + 1);
  const total = Array.from(buckets.values()).reduce(
    (sum, value) => sum + value,
    0
  );
  return Array.from(buckets, ([key, count]) => ({
    key,
    count,
    value: percent(count, total) ?? 0,
  }));
}
const safeRoutes = new Set([
  "/dashboard",
  "/ficha",
  "/relatorio-mensal",
  "/kpi",
  "/residuos",
  "/mirr",
  "/leed",
  "/operacao",
  "/timeline",
  "/fases",
  "/calendario",
  "/certificacoes",
  "/documentacao",
  "/planos",
  "/standards",
]);
export function taskPath(
  task: Pick<DashboardReportingTask, "sourcePath" | "kind" | "period">,
  year: number,
  month: number
) {
  const base = task.sourcePath.split("?")[0];
  if (!safeRoutes.has(base) && !/^\/ficha\/\d+$/.test(base)) return null;
  if (base === "/relatorio-mensal") {
    const period = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(task.period);
    return `/relatorio-mensal?year=${period?.[1] ?? year}&month=${period?.[2] ? Number(period[2]) : month}`;
  }
  if (base === "/leed" && /esq|iaq|site/.test(task.kind))
    return "/leed?tab=reports";
  return task.sourcePath;
}
export interface IntelligencePriority {
  id: string;
  projectId: number;
  project: string;
  label: string;
  detail: string | null;
  owner: string | null;
  date: number | null;
  status: string;
  path: string;
  rank: number;
}
export function priorities(
  projects: DashboardProjectSnapshot[],
  year: number,
  month: number,
  asOf: number
): IntelligencePriority[] {
  const result: IntelligencePriority[] = [];
  for (const project of projects) {
    for (const task of pendingTasks(project)) {
      const path = taskPath(task, year, month);
      if (path)
        result.push({
          id: `${project.id}:task:${task.id}`,
          projectId: project.id,
          project: project.code,
          label: task.label,
          detail: task.company,
          owner: task.owner,
          date: task.dueAt,
          status: task.status,
          path,
          rank: ["late", "overdue"].includes(task.status)
            ? 0
            : task.status === "missing" &&
                task.dueAt !== null &&
                task.dueAt <= asOf
              ? 1
              : ["review", "pending_review", "rejected"].includes(task.status)
                ? 2
                : 4,
        });
    }
    for (const item of (readable(project.phases)?.pending ?? []).filter(item =>
      ["bloqueado", "em_validacao", "em_curso"].includes(item.status)
    ))
      result.push({
        id: `${project.id}:phase:${item.id}`,
        projectId: project.id,
        project: project.code,
        label: `${item.number} · ${item.label}`,
        detail: item.update,
        owner: item.owner,
        date: item.updatedAt,
        status: item.status,
        path: project.code === "SIN01" ? "/fases" : "/timeline",
        rank: item.status === "bloqueado" ? 1 : 5,
      });
    for (const report of readable(project.siteReports)?.reports ?? [])
      if (report.nc > 0 || report.status === "draft")
        result.push({
          id: `${project.id}:site:${report.id}`,
          projectId: project.id,
          project: project.code,
          label: `${report.kind.toUpperCase()} · ${report.companyName}`,
          detail: null,
          owner: null,
          date: report.end,
          status: report.status,
          path: "/leed?tab=reports",
          rank: report.nc > 0 ? 2 : 4,
        });
  }
  return result.sort(
    (a, b) =>
      a.rank - b.rank ||
      (a.date ?? Infinity) - (b.date ?? Infinity) ||
      a.id.localeCompare(b.id)
  );
}
export function agenda(
  workspace: DashboardIntelligenceWorkspace,
  projects = workspace.projects
) {
  const events = projects.flatMap(project =>
    (readable(project.calendar)?.events ?? [])
      .filter(event => !event.corporate)
      .map(event => ({
        ...event,
        projectId: project.id,
        project: project.code,
        path: "/calendario",
      }))
  );
  const corporate = readable(workspace.corporate)?.calendar.events ?? [];
  const seen = new Set<number>();
  for (const event of corporate)
    if (!seen.has(event.id)) {
      seen.add(event.id);
      events.push({
        ...event,
        corporate: true,
        projectId: 0,
        project: "",
        path: "/calendario",
      });
    }
  return events
    .filter(
      event =>
        event.date !== null &&
        event.date >= workspace.asOf &&
        event.date <= workspace.asOf + 30 * 86400000
    )
    .sort((a, b) => a.date! - b.date!);
}
type Metric = DashboardKpiData["metrics"][number];
export function metricKey(metric: Metric) {
  return JSON.stringify([
    metric.id,
    metric.name.trim().toLocaleLowerCase(),
    metric.unit.trim(),
    metric.aggregation,
  ]);
}
export function metricOptions(projects: DashboardProjectSnapshot[]) {
  const options = new Map<string, Metric>();
  for (const project of projects)
    for (const metric of readable(project.kpi)?.metrics ?? [])
      if (!options.has(metricKey(metric)))
        options.set(metricKey(metric), metric);
  return Array.from(options, ([key, metric]) => ({ key, metric }));
}
export function selectedMetrics(
  projects: DashboardProjectSnapshot[],
  key: string
) {
  return projects.map(project => ({
    project,
    metric:
      (readable(project.kpi)?.metrics ?? []).find(
        metric => metricKey(metric) === key
      ) ?? null,
  }));
}
export function metricWeeks(projects: DashboardProjectSnapshot[], key: string) {
  const entries = selectedMetrics(projects, key).filter(entry => entry.metric);
  const sets = entries.map(
    entry =>
      new Set(
        entry
          .metric!.series.filter(
            point => point.value !== null && Number.isFinite(point.value)
          )
          .map(point => point.week)
      )
  );
  const weeks = Array.from(
    new Set(
      entries.flatMap(entry => entry.metric!.series.map(point => point.week))
    )
  ).sort((a, b) => b - a);
  const common =
    weeks.find(week => sets.length > 0 && sets.every(set => set.has(week))) ??
    null;
  return { weeks, common };
}
export function metricComparison(
  projects: DashboardProjectSnapshot[],
  key: string,
  week: number | null
) {
  return selectedMetrics(projects, key).map(({ project, metric }) => {
    const point = metric?.series.find(point => point.week === week);
    return {
      id: project.id,
      name: project.code,
      value: point?.value ?? null,
      contributors: point?.contributors ?? 0,
      unit: metric?.unit ?? null,
      state: project.kpi.state,
    };
  });
}
/** Explicit opt-in only: never add averages, incompatible names/units, or an unavailable source. */
export function sameUnitMetricSum(
  projects: DashboardProjectSnapshot[],
  key: string,
  week: number
): number | null {
  const entries = selectedMetrics(projects, key);
  if (entries.some(entry => entry.metric && entry.metric.aggregation !== "sum"))
    return null;
  return nullableSum(
    entries.map(
      entry => entry.metric?.series.find(point => point.week === week)?.value
    )
  );
}
export function metricSeries(metric: Metric) {
  const weeks = metric.series.map(point => point.week);
  if (!weeks.length) return [];
  const first = Math.min(...weeks),
    last = Math.max(...weeks);
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const week = first + index,
      point = metric.series.find(point => point.week === week);
    return {
      week,
      value: point?.value ?? null,
      contributors: point?.contributors ?? 0,
    };
  });
}
export function wasteComparison(projects: DashboardProjectSnapshot[]) {
  return projects.map(project => ({
    id: project.id,
    name: project.code,
    value: readable(project.waste)?.tonnes ?? null,
    records: readable(project.waste)?.records ?? null,
  }));
}
export function wasteDestinations(projects: DashboardProjectSnapshot[]) {
  const buckets = new Map<string, number>();
  for (const project of projects)
    for (const destination of readable(project.waste)?.destinations ?? [])
      buckets.set(
        destination.key,
        (buckets.get(destination.key) ?? 0) + destination.tonnes
      );
  return Array.from(buckets, ([key, value]) => ({ key, value }));
}
export function phaseChart(projects: DashboardProjectSnapshot[]) {
  return projects.flatMap(project =>
    (readable(project.phases)?.rows ?? []).map(row => ({
      ...row,
      projectId: project.id,
      project: project.code,
      label: `${project.code} · ${row.name}`,
      completePct: percent(row.completed, row.total),
      pendingPct: percent(row.pending, row.total),
      otherPct: percent(
        Math.max(0, row.total - row.completed - row.pending),
        row.total
      ),
    }))
  );
}
export function monthlyStrip(
  project: DashboardProjectSnapshot,
  year: number,
  month: number,
  asOf: number
) {
  const data = readable(project.monthly);
  if (!data) return [];
  return Array.from({ length: 12 }, (_, index) => {
    const number = index + 1,
      report = data.reports.find(report => report.month === number);
    return {
      month: number,
      status: report?.status ?? "uncreated",
      overdue:
        !!report &&
        report.status !== "finalized" &&
        report.dueAt !== null &&
        report.dueAt < asOf,
      selected: number === month,
      path: `/relatorio-mensal?year=${year}&month=${number}`,
      report,
    };
  });
}
export function corporateTotals(workspace: DashboardIntelligenceWorkspace) {
  const data = readable(workspace.corporate);
  return data
    ? {
        assessed: nullableSum(data.iso.map(row => row.assessed)) ?? 0,
        verified: nullableSum(data.iso.map(row => row.verified)) ?? 0,
        pending: nullableSum(data.iso.map(row => row.pending)) ?? 0,
      }
    : null;
}
