import { isoMonday, numericValue } from "@shared/kpi-forecast";

export type DecisionMetric = {
  id: number;
  name: string;
  nameEn?: string | null;
  unit: string;
  category: string;
  inputType?: string;
  formulaType?: string | null;
  sortOrder?: number | string | null;
};
export type DecisionValue = {
  metricId: number;
  value: unknown;
  companyId: number;
  companyName?: string;
  sourceType?: string;
  parentCompanyId?: number | null;
  weekNumber: number;
  weekYear: number;
};
export type DecisionSubmission = {
  id: number;
  companyId: number;
  companyName?: string;
  shortName?: string;
  sourceType?: string;
  parentCompanyId?: number | null;
  weekNumber: number;
  weekYear: number;
  status?: string | null;
  contributorName?: string | null;
  createdAt?: string | Date | null;
};
export type DecisionPeriod = { year: number; start: number; end: number };
export type DecisionCompany = {
  id: number;
  name?: string;
  shortName?: string;
  sourceType?: string;
};
export const exactNumber = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2 }).format(
        value
      );
export function periodWeeks(period: DecisionPeriod) {
  if (period.start > period.end) return [];
  return Array.from(
    { length: Math.min(53, Math.max(0, period.end - period.start + 1)) },
    (_, index) => period.start + index
  ).filter(week => isoMonday(period.year, week) !== null);
}
export function inPeriod(
  row: { weekYear: number; weekNumber: number },
  period: DecisionPeriod
) {
  return (
    Number(row.weekYear) === period.year &&
    Number(row.weekNumber) >= period.start &&
    Number(row.weekNumber) <= period.end &&
    isoMonday(period.year, Number(row.weekNumber)) !== null
  );
}
export function metricPresentation(
  metric: DecisionMetric
): "snapshot" | "average" | "sum" {
  const unit = metric.unit.toLowerCase();
  const name = metric.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    unit.includes("%") ||
    unit.includes("/") ||
    unit.includes("db") ||
    name.includes("distancia media")
  )
    return "average";
  if (
    /(manutenc|limpeza|derrame|incidente|toolbox|sugest|observac|queixa)/.test(
      name
    )
  )
    return "sum";
  if (
    ["workforce", "transport", "generators"].includes(metric.category) &&
    /^(n[.º°o]*|pessoas|trabalhadores|un|unid\.?)$/i.test(unit.trim())
  )
    return "snapshot";
  return "sum";
}
export function metricAnalysis(
  metric: DecisionMetric,
  rows: DecisionValue[],
  period: DecisionPeriod,
  companyId?: number
) {
  const selected = rows.filter(
    row =>
      Number(row.metricId) === Number(metric.id) &&
      inPeriod(row, period) &&
      (!companyId || Number(row.companyId) === companyId)
  );
  const valid = selected.flatMap(row => {
    const value = numericValue(row.value);
    return value === null || value < 0 ? [] : [{ ...row, value }];
  });
  const companyMap = new Map<
    number,
    { id: number; name: string; sourceType: string }
  >();
  for (const row of valid)
    companyMap.set(Number(row.companyId), {
      id: Number(row.companyId),
      name: row.companyName || `Empresa ${row.companyId}`,
      sourceType: row.sourceType || "ee",
    });
  const companies = Array.from(companyMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "pt")
  );
  const mode = metricPresentation(metric);
  const weeks = periodWeeks(period).map(week => {
    const values = valid.filter(row => Number(row.weekNumber) === week);
    const total = values.length
      ? values.reduce((sum, row) => sum + row.value, 0) /
        (mode === "average" ? values.length : 1)
      : null;
    const entry: Record<string, number | string | null> = {
      week,
      name: `S${week}`,
      total,
      contributors: new Set(values.map(row => Number(row.companyId))).size,
    };
    for (const company of companies) {
      const own = values.filter(row => Number(row.companyId) === company.id);
      entry[`c_${company.id}`] = own.length
        ? own.reduce((sum, row) => sum + row.value, 0) /
          (mode === "average" ? own.length : 1)
        : null;
    }
    return entry;
  });
  const observed = weeks.filter(week => week.total !== null);
  const latest = observed.at(-1);
  const previous = latest
    ? weeks.find(week => Number(week.week) === Number(latest.week) - 1)
    : undefined;
  const sameBase =
    !!latest &&
    !!previous &&
    previous.total !== null &&
    companies.every(
      company =>
        (latest[`c_${company.id}`] !== null) ===
        (previous[`c_${company.id}`] !== null)
    );
  const difference = sameBase
    ? Number(latest!.total) - Number(previous!.total)
    : null;
  const percentage =
    difference !== null && Number(previous!.total) !== 0
      ? (difference / Number(previous!.total)) * 100
      : null;
  const value = !observed.length
    ? null
    : mode === "snapshot"
      ? Number(latest!.total)
      : observed.reduce((sum, week) => sum + Number(week.total), 0) /
        (mode === "average" ? observed.length : 1);
  const contributions = companies.map(company => {
    const own = valid.filter(row => Number(row.companyId) === company.id);
    const ownWeeks = weeks.filter(week => week[`c_${company.id}`] !== null);
    const value =
      mode === "snapshot"
        ? (latest?.[`c_${company.id}`] as number | null)
        : ownWeeks.reduce(
            (sum, week) => sum + Number(week[`c_${company.id}`]),
            0
          ) / (mode === "average" ? ownWeeks.length : 1);
    return {
      ...company,
      value: value ?? null,
      weeks: ownWeeks.length,
      zeroValues: own.filter(row => row.value === 0).length,
    };
  });
  return {
    mode,
    value,
    weeks,
    observed,
    latest,
    previous,
    difference,
    percentage,
    sameBase,
    companies,
    contributions,
    invalid: selected.length - valid.length,
    zeroValues: valid.filter(row => row.value === 0).length,
    missingWeeks: weeks.length - observed.length,
  };
}
export function submissionLabel(status?: string | null) {
  return status === "draft"
    ? "Rascunho"
    : status === "partial"
      ? "Contributo EEP"
      : status === "submitted"
        ? "Submetido"
        : status === "approved"
          ? "Estado registado: aprovado"
          : status
            ? `Estado: ${status}`
            : "Estado não indicado";
}
export function reportingSummary(
  rows: DecisionSubmission[],
  period: DecisionPeriod
) {
  const scoped = rows.filter(row => inPeriod(row, period));
  return {
    scoped,
    draft: scoped.filter(row => row.status === "draft").length,
    submitted: scoped.filter(row => row.status === "submitted").length,
    partial: scoped.filter(row => row.status === "partial").length,
    other: scoped.filter(
      row => !["draft", "submitted", "partial"].includes(row.status || "")
    ).length,
  };
}
