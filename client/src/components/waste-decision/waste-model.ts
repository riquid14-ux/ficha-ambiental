export type WasteRecord = {
  id: number;
  projectId?: number;
  subProjectId?: number | null;
  subProjectName?: string | null;
  companyId?: number | null;
  companyName?: string | null;
  parentCompanyId?: number | null;
  date?: number | string | Date | null;
  egarId?: string | null;
  egarLink?: string | null;
  operator?: string | null;
  lerCode: string;
  designation?: string | null;
  quantity?: string | number | null;
  correctedQuantity?: string | number | null;
  destination?: string | null;
  month: number;
  year: number;
  createdBy?: number | null;
  createdAt?: string | Date;
};

export type LerReference = { code: string; name: string; hazardous: boolean };
export type WasteFilters = {
  search: string;
  fromMonth: string;
  toMonth: string;
  ler: string;
  hazard: string;
  destination: string;
  operator: string;
  company: string;
  quality: string;
};
export const EMPTY_WASTE_FILTERS: WasteFilters = {
  search: "",
  fromMonth: "1",
  toMonth: "12",
  ler: "all",
  hazard: "all",
  destination: "all",
  operator: "all",
  company: "all",
  quality: "all",
};
export const WASTE_MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];
export const WASTE_DESTINATIONS = [
  { key: "recycled", label: "Reciclagem declarada", color: "#0f8479" },
  {
    key: "incinerated",
    label: "Incineração / valorização energética declarada",
    color: "#be7b17",
  },
  { key: "landfill", label: "Aterro / eliminação declarada", color: "#cc5368" },
  { key: "unknown", label: "Destino não indicado", color: "#788799" },
];

export function formatTonnes(value: number) {
  return new Intl.NumberFormat("pt-PT", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value);
}

/** Only plain decimal quantities are accepted. No unit-bearing values or implicit conversions. */
export function parseTonnes(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) && number >= 0 ? number : null;
}
export function wasteQuantity(row: WasteRecord) {
  const corrected =
    row.correctedQuantity !== null &&
    row.correctedQuantity !== undefined &&
    String(row.correctedQuantity).trim() !== "";
  return {
    value: parseTonnes(corrected ? row.correctedQuantity : row.quantity),
    corrected,
  };
}
export function normaliseLer(code: string) {
  return code.replace(/[\s*]/g, "").padStart(6, "0");
}
export function wasteHazard(
  row: WasteRecord,
  catalog: LerReference[]
): "hazardous" | "nonhazardous" | "unknown" {
  const reference = catalog.find(
    item => normaliseLer(item.code) === normaliseLer(row.lerCode)
  );
  return reference
    ? reference.hazardous
      ? "hazardous"
      : "nonhazardous"
    : "unknown";
}
export function safeEgarUrl(value?: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
export function wasteOperator(row: WasteRecord): string {
  // Existing editor stores transport | reception in a single field. Do not invent separate operators.
  return (row.operator || "")
    .split("|")
    .map(part => part.trim())
    .filter(Boolean)
    .join(" | ");
}
export function wasteDate(value: WasteRecord["date"]): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date =
    value instanceof Date
      ? value
      : new Date(
          typeof value === "string" && /^\d+$/.test(value)
            ? Number(value)
            : value
        );
  return Number.isFinite(date.getTime()) ? date : null;
}
export function wasteGaps(row: WasteRecord, catalog: LerReference[]): string[] {
  const gaps: string[] = [];
  if (!row.egarId?.trim()) gaps.push("N.º e-GAR em falta");
  if (!safeEgarUrl(row.egarLink))
    gaps.push(
      row.egarLink?.trim()
        ? "Ligação documental inválida"
        : "Ligação documental em falta"
    );
  if (!wasteOperator(row)) gaps.push("Operador em falta");
  if (!row.companyId) gaps.push("Entidade não atribuída");
  if (!row.subProjectId) gaps.push("Subprojecto não atribuído");
  if (!wasteDate(row.date)) gaps.push("Data inválida ou em falta");
  if (wasteQuantity(row).value === null)
    gaps.push("Quantidade inválida / unidade não interpretável");
  if (!Number.isInteger(row.month) || row.month < 1 || row.month > 12)
    gaps.push("Mês inválido");
  if (
    !WASTE_DESTINATIONS.some(
      item => item.key !== "unknown" && item.key === row.destination
    )
  )
    gaps.push("Destino não indicado");
  if (wasteHazard(row, catalog) === "unknown")
    gaps.push("LER sem classificação no catálogo");
  return gaps;
}
export function filterWasteRecords(
  rows: WasteRecord[],
  filters: WasteFilters,
  catalog: LerReference[]
): WasteRecord[] {
  const needle = filters.search.trim().toLocaleLowerCase("pt-PT");
  return rows.filter(row => {
    const quantity = wasteQuantity(row);
    const gaps = wasteGaps(row, catalog);
    const company = row.companyId ? String(row.companyId) : "unassigned";
    const destination = WASTE_DESTINATIONS.some(
      item => item.key !== "unknown" && item.key === row.destination
    )
      ? row.destination
      : "unknown";
    const validMonth =
      Number.isInteger(row.month) && row.month >= 1 && row.month <= 12;
    // Unusable months remain visible for the full year, so their quality issues are not hidden.
    if (
      (!validMonth &&
        (filters.fromMonth !== "1" || filters.toMonth !== "12")) ||
      (validMonth &&
        (row.month < Number(filters.fromMonth) ||
          row.month > Number(filters.toMonth)))
    )
      return false;
    if (filters.ler !== "all" && normaliseLer(row.lerCode) !== filters.ler)
      return false;
    if (
      filters.hazard !== "all" &&
      wasteHazard(row, catalog) !== filters.hazard
    )
      return false;
    if (filters.destination !== "all" && destination !== filters.destination)
      return false;
    if (
      filters.operator !== "all" &&
      (wasteOperator(row) || "unassigned") !== filters.operator
    )
      return false;
    if (filters.company !== "all" && company !== filters.company) return false;
    if (filters.quality === "gaps" && gaps.length === 0) return false;
    if (filters.quality === "document" && safeEgarUrl(row.egarLink))
      return false;
    if (filters.quality === "quantity" && quantity.value !== null) return false;
    if (filters.quality === "available" && gaps.length > 0) return false;
    return (
      !needle ||
      [
        row.egarId,
        row.lerCode,
        row.designation,
        row.operator,
        row.companyName,
        row.subProjectName,
      ].some(value => value?.toLocaleLowerCase("pt-PT").includes(needle))
    );
  });
}
export function summarizeWaste(rows: WasteRecord[], catalog: LerReference[]) {
  const monthly = WASTE_MONTHS.map((label, index) => ({
    month: index + 1,
    label,
    total: 0,
    recycled: 0,
    incinerated: 0,
    landfill: 0,
    unknown: 0,
    records: 0,
    quantified: 0,
  }));
  const destinations = Object.fromEntries(
    WASTE_DESTINATIONS.map(item => [
      item.key,
      { ...item, total: 0, records: 0, quantified: 0 },
    ])
  ) as Record<
    string,
    {
      key: string;
      label: string;
      color: string;
      total: number;
      records: number;
      quantified: number;
    }
  >;
  const ler = new Map<
    string,
    {
      code: string;
      label: string;
      total: number;
      records: number;
      quantified: number;
      hazard: string;
    }
  >();
  const companies = new Map<
    string,
    {
      key: string;
      label: string;
      total: number;
      records: number;
      quantified: number;
    }
  >();
  let total = 0,
    quantified = 0,
    invalid = 0,
    corrected = 0,
    hazardous = 0,
    nonhazardous = 0,
    unclassified = 0,
    withGaps = 0,
    documentsMissing = 0,
    invalidPeriod = 0;
  for (const row of rows) {
    const quantity = wasteQuantity(row);
    const value = quantity.value;
    const hazard = wasteHazard(row, catalog);
    const destination =
      destinations[row.destination || ""] || destinations.unknown;
    const month = monthly.find(item => item.month === row.month);
    const code = normaliseLer(row.lerCode);
    const lerRow = ler.get(code) || {
      code,
      label:
        row.designation ||
        catalog.find(item => normaliseLer(item.code) === code)?.name ||
        "Sem designação",
      total: 0,
      records: 0,
      quantified: 0,
      hazard,
    };
    const companyKey = row.companyId ? String(row.companyId) : "unassigned";
    const company = companies.get(companyKey) || {
      key: companyKey,
      label: row.companyName || "Sem entidade atribuída",
      total: 0,
      records: 0,
      quantified: 0,
    };
    lerRow.records++;
    company.records++;
    destination.records++;
    if (month) month.records++;
    else invalidPeriod++;
    if (wasteGaps(row, catalog).length) withGaps++;
    if (!safeEgarUrl(row.egarLink)) documentsMissing++;
    if (value === null) invalid++;
    else {
      total += value;
      quantified++;
      if (quantity.corrected) corrected++;
      if (hazard === "hazardous") hazardous += value;
      else if (hazard === "nonhazardous") nonhazardous += value;
      else unclassified += value;
      destination.total += value;
      lerRow.total += value;
      company.total += value;
      destination.quantified++;
      lerRow.quantified++;
      company.quantified++;
      if (month) {
        month.total += value;
        month.quantified++;
        month[
          destination.key as "recycled" | "incinerated" | "landfill" | "unknown"
        ] += value;
      }
    }
    ler.set(code, lerRow);
    companies.set(companyKey, company);
  }
  return {
    records: rows.length,
    total,
    quantified,
    invalid,
    corrected,
    hazardous,
    nonhazardous,
    unclassified,
    withGaps,
    documentsMissing,
    invalidPeriod,
    monthly,
    destinations: Object.values(destinations),
    ler: Array.from(ler.values()).sort(
      (a, b) => b.total - a.total || a.code.localeCompare(b.code)
    ),
    companies: Array.from(companies.values()).sort(
      (a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt")
    ),
  };
}
