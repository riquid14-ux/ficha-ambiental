export type DecisionReading = { metricCode: string; value: unknown; measuredAt: number; dataQuality: string; granularity?: string; isDemo?: boolean; source?: string };
export type DecisionInvoice = { totalCost?: unknown; periodStart?: string; periodEnd?: string; invoiceType?: string };
export function finiteValue(value: unknown): number | null {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
export function readingDay(value: number): string | null {
  return Number.isFinite(value) ? new Date(value).toISOString().slice(0, 10) : null;
}
export function decisionPeriod(startDate: string, endDate: string) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return { days: 0, valid: false };
  return { days: Math.floor((end - start) / 86_400_000) + 1, valid: true };
}
export function buildDecisionSummary(readings: DecisionReading[], invoices: DecisionInvoice[], startDate: string, endDate: string) {
  const period = decisionPeriod(startDate, endDate);
  const usable = readings.filter(row => row.dataQuality !== "invalid" && finiteValue(row.value) !== null && Number.isFinite(Number(row.measuredAt)))
    .filter(row => { const day = readingDay(Number(row.measuredAt)); return day !== null && day >= startDate && day <= endDate; });
  const daily = usable.filter(row => row.granularity === "diario");
  const entries = (code: string) => daily.filter(row => row.metricCode === code);
  const sum = (code: string) => { const rows = entries(code); return rows.length ? rows.reduce((total, row) => total + Number(row.value), 0) : null; };
  const daysFor = (code: string) => new Set(entries(code).map(row => readingDay(Number(row.measuredAt))));
  const siteDays = daysFor("site_energy_kwh_daily");
  const itDays = daysFor("it_energy_kwh_daily");
  const waterDays = daysFor("water_consumption_m3_daily");
  const pairedEnergyDays = Array.from(siteDays).filter(day => itDays.has(day));
  const pairedWaterDays = Array.from(waterDays).filter(day => itDays.has(day));
  const measuredDays = new Set(daily.map(row => readingDay(Number(row.measuredAt)))).size;
  const costs = invoices.map(invoice => finiteValue(invoice.totalCost)).filter((value): value is number => value !== null);
  const latestAt = usable.length ? Math.max(...usable.map(row => Number(row.measuredAt))) : null;
  const realRows = usable.filter(row => !row.isDemo);
  return {
    period, measuredDays, pairedEnergyDays: pairedEnergyDays.length, pairedWaterDays: pairedWaterDays.length,
    energyCoverage: period.days ? Math.min(100, pairedEnergyDays.length / period.days * 100) : null,
    siteEnergy: sum("site_energy_kwh_daily"), itEnergy: sum("it_energy_kwh_daily"), waterM3: sum("water_consumption_m3_daily"),
    siteDays: siteDays.size, itDays: itDays.size, waterDays: waterDays.size,
    invoiceCount: invoices.length, pricedInvoiceCount: costs.length, invoiceCost: costs.length ? costs.reduce((total, value) => total + value, 0) : null,
    invoicesOutsideWindow: invoices.filter(invoice => (invoice.periodStart && invoice.periodStart < startDate) || (invoice.periodEnd && invoice.periodEnd > endDate)).length,
    latestAt, demoRows: usable.length - realRows.length, realRows: realRows.length,
    warningRows: usable.filter(row => row.dataQuality === "warning").length,
    invalidRows: readings.filter(row => row.dataQuality === "invalid").length,
    sources: Array.from(new Set(usable.map(row => row.source).filter((value): value is string => Boolean(value)))),
    energyPeriodsAligned: siteDays.size > 0 && siteDays.size === itDays.size && pairedEnergyDays.length === siteDays.size,
  };
}
export function scenarioMissingInputs(assumptions: Record<string, unknown> | null | undefined): string[] {
  return ["tiEnergyKwh", "baselinePue", "baselineWaterM3", "baselineMaintenanceEur", "electricityPriceEurKwh", "waterPriceEurM3", "carbonFactorKgKwh", "targetPue", "targetWueLkwh", "maintenanceEur"].filter(key => finiteValue(assumptions?.[key]) === null);
}
