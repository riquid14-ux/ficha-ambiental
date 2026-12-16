import { z } from "zod";

// Only methodology belongs in source control. Inventory data is explicitly imported by an administrator.
export const GHG_FINOPS_FACTORS = Object.freeze({
  hvo: 0.09,
  diesel: 0.9,
  electricity: 0.022,
});
const quantity = z.number().finite().min(0).max(1e12).nullable();
export const ghgMonth = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
export const ghgEnergySchema = z.strictObject({
  month: ghgMonth,
  siteMwh: quantity,
  itMwh: quantity,
  hvoL: quantity,
  dieselL: quantity,
  pue: quantity,
});
export const ghgWasteSchema = z.strictObject({
  code: z.string().regex(/^PT\d{8,30}$/),
  date: z
    .string()
    .regex(/^20\d{2}-\d{2}-\d{2}$/)
    .nullable(),
  operation: z.string().max(12),
  correctedKg: quantity,
  finalKg: quantity,
  estimatedKg: quantity,
});
export const ghgWasteMonthlySchema = z.strictObject({
  month: ghgMonth,
  recoveryT: quantity,
  disposalT: quantity,
});
export const ghgDataSchema = z.strictObject({
  energy: z.array(ghgEnergySchema).max(600),
  waste: z.array(ghgWasteSchema).max(3000),
  wasteMonthly: z.array(ghgWasteMonthlySchema).max(600),
});
export const ghgSettingsSchema = z
  .strictObject({
    wasteSource: z.enum(["finops", "egar"]),
    perimeter: z.string().trim().min(1).max(200),
    scope2Method: z.enum(["finops", "location", "market"]),
    locationFactor: quantity,
    marketFactor: quantity,
    locationReference: z.string().max(300),
    marketReference: z.string().max(300),
    recoveryFactor: z.number().finite().nonnegative().max(1e6),
    disposalFactor: z.number().finite().nonnegative().max(1e6),
    wasteFactorStatus: z.enum(["pending", "confirmed"]),
    wasteFactorReference: z.string().max(300),
    baseYear: z.number().int().min(2000).max(2099).nullable(),
    boundary: z.string().max(300),
    gwp: z.string().max(100),
    recalculationPolicy: z.string().max(500),
    sources: z
      .array(
        z.strictObject({
          name: z.string().trim().min(1).max(100),
          reference: z.string().max(400),
          status: z.enum(["manual", "configured", "pending"]),
        })
      )
      .max(10),
  })
  .superRefine((v, ctx) => {
    if (v.locationFactor !== null && !v.locationReference.trim())
      ctx.addIssue({
        code: "custom",
        path: ["locationReference"],
        message: "Indique a referência / Reference required",
      });
    if (v.marketFactor !== null && !v.marketReference.trim())
      ctx.addIssue({
        code: "custom",
        path: ["marketReference"],
        message: "Indique a referência / Reference required",
      });
    if (v.wasteFactorStatus === "confirmed" && !v.wasteFactorReference.trim())
      ctx.addIssue({
        code: "custom",
        path: ["wasteFactorReference"],
        message: "Referência obrigatória / Reference required",
      });
  });
export type GhgSettings = z.infer<typeof ghgSettingsSchema>;
export type GhgData = z.infer<typeof ghgDataSchema>;
export type GhgWaste = z.infer<typeof ghgWasteSchema>;
export const GHG_GAPS = [
  { id: "1.refrigerants", pt: "Fluidos refrigerantes", en: "Refrigerants" },
  {
    id: "1.sf6",
    pt: "SF₆, extinção de incêndio e viaturas",
    en: "SF₆, fire suppression and vehicles",
  },
  {
    id: "2.methods",
    pt: "Scope 2: dois métodos e escritórios",
    en: "Scope 2: both methods and offices",
  },
  { id: "3.1", pt: "Compras e água", en: "Purchased goods and water" },
  {
    id: "3.2",
    pt: "Construção / bens de capital",
    en: "Construction / capital goods",
  },
  {
    id: "3.3",
    pt: "Upstream de energia: fatores pendentes",
    en: "Upstream energy: factors pending",
  },
  { id: "3.4", pt: "Transporte", en: "Transportation" },
  {
    id: "3.5",
    pt: "Reconciliação do perímetro FIN-OPS / e-GAR",
    en: "FIN-OPS / e-GAR perimeter reconciliation",
  },
  {
    id: "3.6-7",
    pt: "Viagens e deslocações",
    en: "Business travel and commuting",
  },
  {
    id: "3.13",
    pt: "Ativos arrendados e fronteira colocation",
    en: "Leased assets and colocation boundary",
  },
];
export function emptyGhgSettings(): GhgSettings {
  return {
    wasteSource: "finops",
    perimeter: "Por definir / To be defined",
    scope2Method: "finops",
    locationFactor: null,
    marketFactor: null,
    locationReference: "",
    marketReference: "",
    recoveryFactor: 21.294,
    disposalFactor: 467,
    wasteFactorStatus: "pending",
    wasteFactorReference:
      "DEFRA/BEIS: valorização / recovery; eliminação aproximada / approximate disposal — confirmar ano / confirm year",
    baseYear: null,
    boundary: "",
    gwp: "",
    recalculationPolicy: "",
    sources: [
      { name: "FIN-OPS", reference: "", status: "pending" },
      { name: "e-GAR", reference: "", status: "pending" },
      { name: "Microsoft 365", reference: "", status: "pending" },
    ],
  };
}
const knownSum = (values: (number | null)[]) =>
  values.some(v => v !== null)
    ? values.reduce<number>((s, v) => s + (v ?? 0), 0)
    : null;
const completeSum = (values: (number | null)[]) =>
  values.every(v => v !== null) ? knownSum(values) : null;
export function deduplicateGhgWaste(rows: GhgWaste[]) {
  const byCode = new Map<string, GhgWaste>();
  let duplicates = 0;
  for (const row of rows) {
    const previous = byCode.get(row.code);
    if (previous) duplicates++;
    const rank = (v: GhgWaste) =>
      v.correctedKg !== null
        ? 3
        : v.finalKg !== null
          ? 2
          : v.estimatedKg !== null
            ? 1
            : 0;
    if (!previous || rank(row) >= rank(previous)) byCode.set(row.code, row);
  }
  return { rows: Array.from(byCode.values()), duplicates };
}
export function calculateGhg(
  data: GhgData,
  settings: GhgSettings,
  year?: number
) {
  const dedup = deduplicateGhgWaste(data.waste);
  const months = new Set([
    ...data.energy.map(r => r.month),
    ...data.wasteMonthly.map(r => r.month),
    ...dedup.rows.flatMap(r => (r.date ? [r.date.slice(0, 7)] : [])),
  ]);
  const calendarYears = year
    ? [year]
    : Array.from(
        new Set(Array.from(months).map(month => Number(month.slice(0, 4))))
      );
  for (const calendarYear of calendarYears)
    for (let m = 1; m <= 12; m++)
      months.add(`${calendarYear}-${String(m).padStart(2, "0")}`);
  let estimatedWeights = 0,
    missingDates = 0,
    invalidOperations = 0;
  const records = dedup.rows.filter(r => {
    if (!r.date) {
      missingDates++;
      return false;
    }
    if (year && !r.date.startsWith(String(year))) return false;
    if (r.correctedKg === null && r.finalKg === null && r.estimatedKg !== null)
      estimatedWeights++;
    if (!/^[RD]\d{1,2}$/.test(r.operation)) invalidOperations++;
    return true;
  });
  const monthly = Array.from(months)
    .sort()
    .filter(m => !year || m.startsWith(String(year)))
    .map(month => {
      const energy = data.energy.find(r => r.month === month);
      const finopsWaste = data.wasteMonthly.find(r => r.month === month);
      const scope1 = energy
        ? completeSum([
            energy.hvoL === null ? null : energy.hvoL * GHG_FINOPS_FACTORS.hvo,
            energy.dieselL === null
              ? null
              : energy.dieselL * GHG_FINOPS_FACTORS.diesel,
          ])
        : null;
      const electricity = (factor: number | null) =>
        energy?.siteMwh != null && factor !== null
          ? energy.siteMwh * 1000 * factor
          : null;
      const scope2Finops = electricity(GHG_FINOPS_FACTORS.electricity),
        scope2Location = electricity(settings.locationFactor),
        scope2Market = electricity(settings.marketFactor);
      const scope2 =
        settings.scope2Method === "location"
          ? scope2Location
          : settings.scope2Method === "market"
            ? scope2Market
            : scope2Finops;
      const wasteRows = records.filter(r => r.date!.startsWith(month));
      const egarValues = wasteRows.map(r => {
        const kg = r.correctedKg ?? r.finalKg ?? r.estimatedKg;
        return kg === null
          ? null
          : /^R\d{1,2}$/.test(r.operation)
            ? (kg / 1000) * settings.recoveryFactor
            : /^D\d{1,2}$/.test(r.operation)
              ? (kg / 1000) * settings.disposalFactor
              : null;
      });
      const scope3Egar = egarValues.length ? completeSum(egarValues) : null;
      const scope3Finops = finopsWaste
        ? completeSum([
            finopsWaste.recoveryT === null
              ? null
              : finopsWaste.recoveryT * settings.recoveryFactor,
            finopsWaste.disposalT === null
              ? null
              : finopsWaste.disposalT * settings.disposalFactor,
          ])
        : null;
      const scope3 =
        settings.wasteSource === "egar" ? scope3Egar : scope3Finops;
      const energyTotal = completeSum([scope1, scope2]);
      return {
        month,
        scope1,
        scope2,
        scope2Finops,
        scope2Location,
        scope2Market,
        scope3,
        scope3Egar,
        scope3Finops,
        partialTotal: knownSum([scope1, scope2, scope3]),
        siteMwh: energy?.siteMwh ?? null,
        itMwh: energy?.itMwh ?? null,
        pue: energy?.pue ?? null,
        intensity:
          energyTotal !== null && energy?.itMwh && energy.itMwh > 0
            ? energyTotal / energy.itMwh
            : null,
      };
    });
  const total = (
    key:
      | "scope1"
      | "scope2"
      | "scope3"
      | "scope2Finops"
      | "scope2Location"
      | "scope2Market"
      | "siteMwh"
      | "itMwh"
  ) => knownSum(monthly.map(r => r[key]));
  const totals = {
    scope1: total("scope1"),
    scope2: total("scope2"),
    scope3: total("scope3"),
    scope2Finops: total("scope2Finops"),
    scope2Location: total("scope2Location"),
    scope2Market: total("scope2Market"),
    siteMwh: total("siteMwh"),
    itMwh: total("itMwh"),
  };
  return {
    monthly,
    totals: {
      ...totals,
      partialTotal: knownSum([totals.scope1, totals.scope2, totals.scope3]),
    },
    quality: {
      duplicates: dedup.duplicates,
      estimatedWeights,
      missingDates,
      invalidOperations,
      missingEnergyMonths: monthly
        .filter(r => r.siteMwh === null)
        .map(r => r.month),
      missingScope1Months: monthly
        .filter(r => r.scope1 === null)
        .map(r => r.month),
      missingWasteMonths: monthly
        .filter(r => r.scope3 === null)
        .map(r => r.month),
      knownScope1Months: monthly.filter(r => r.scope1 !== null).length,
      knownScope2Months: monthly.filter(r => r.scope2 !== null).length,
      knownScope3Months: monthly.filter(r => r.scope3 !== null).length,
    },
    certified: false as const,
    partial: true as const,
  };
}
export type GhgSummary = ReturnType<typeof calculateGhg>;
export type GhgImportMeta = {
  filename: string;
  sha256: string;
  importedAt: string;
  importedBy: number;
  format: string;
  counts: { energy: number; waste: number; wasteMonthly: number };
  warnings: string[];
};
export type GhgWorkspace = {
  schemaVersion: 1;
  version: number;
  settings: GhgSettings;
  data: GhgData;
  imports: GhgImportMeta[];
  updatedAt: string | null;
};
export function emptyGhgWorkspace(): GhgWorkspace {
  return {
    schemaVersion: 1,
    version: 0,
    settings: emptyGhgSettings(),
    data: { energy: [], waste: [], wasteMonthly: [] },
    imports: [],
    updatedAt: null,
  };
}
