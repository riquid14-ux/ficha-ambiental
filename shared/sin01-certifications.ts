import { z } from "zod";

export const SIN01_CERTIFICATION_VERSION = 1;
const text = z.string().trim().max(2000);
const short = z.string().trim().max(300);
const optionalNumber = z.number().finite().nonnegative().nullable();
export const sin01MonthlyFields = [
  "totalKwh",
  "itKwh",
  "gridKwh",
  "onSiteRenewableKwh",
  "generatorKwh",
  "renewableKwh",
  "reusedHeatKwh",
  "waterM3",
  "freshWaterM3",
  "potableWaterM3",
  "seawaterM3",
  "reusedWaterM3",
  "networkTb",
  "storagePb",
  "installedServers",
  "installedRacks",
  "floorAreaM2",
  "itPowerKw",
  "temperatureC",
  "humidityPercent",
  "coolingInC",
  "coolingOutC",
  "wasteKg",
  "divertedWasteKg",
  "co2Ppm",
  "tvocUgM3",
] as const;
export type Sin01MonthlyField = (typeof sin01MonthlyFields)[number];
export const sin01MonthSchema = z
  .object({
    month: z.number().int().min(1).max(12),
    totalKwh: optionalNumber,
    itKwh: optionalNumber,
    gridKwh: optionalNumber,
    onSiteRenewableKwh: optionalNumber,
    generatorKwh: optionalNumber,
    renewableKwh: optionalNumber,
    reusedHeatKwh: optionalNumber,
    waterM3: optionalNumber,
    freshWaterM3: optionalNumber,
    potableWaterM3: optionalNumber,
    seawaterM3: optionalNumber,
    reusedWaterM3: optionalNumber,
    networkTb: optionalNumber,
    storagePb: optionalNumber,
    installedServers: optionalNumber,
    installedRacks: optionalNumber,
    floorAreaM2: optionalNumber,
    itPowerKw: optionalNumber,
    temperatureC: z.number().finite().min(-50).max(100).nullable(),
    humidityPercent: z.number().finite().min(0).max(100).nullable(),
    coolingInC: z.number().finite().min(-50).max(100).nullable(),
    coolingOutC: z.number().finite().min(-50).max(100).nullable(),
    wasteKg: optionalNumber,
    divertedWasteKg: optionalNumber,
    co2Ppm: optionalNumber,
    tvocUgM3: optionalNumber,
    note: text,
  })
  .strict();
export const sin01EvidenceSchema = z
  .object({
    id: short.min(1),
    title: short.min(1),
    fileKey: z.string().max(600),
    filename: short,
    mimeType: short,
    createdAt: z.number().int(),
    createdBy: z.number().int(),
  })
  .strict();
export const sin01CheckSchema = z
  .object({
    id: short.min(1),
    status: z.enum(["todo", "review", "validated"]),
    owner: short,
    dueDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
    note: text,
    evidenceIds: z.array(short).max(30),
  })
  .strict();
export const sin01GeneratorSchema = z
  .object({
    id: short.min(1),
    name: short,
    model: short,
    electricKw: optionalNumber,
    thermalKw: optionalNumber,
    efficiency: z.number().min(0.01).max(1).nullable(),
    exclusivelyBiomass: z.boolean(),
    lastReadingDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
    testHours: optionalNumber,
    emergencyHours: optionalNumber,
    remainingTests: z.number().int().nonnegative().nullable(),
    testDurationHours: optionalNumber,
    litresPerHour: optionalNumber,
    pessimisticEmergencyHours: optionalNumber,
    note: text,
  })
  .strict();
export const sin01FuelSchema = z
  .object({
    id: short.min(1),
    generatorId: short,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    fuel: z.enum(["diesel", "hvo", "other"]),
    litres: z.number().finite().nonnegative(),
    factorKgCo2PerLitre: optionalNumber,
    zeroRatedConfirmed: z.boolean(),
    proofEvidenceId: short,
    note: text,
  })
  .strict();
export const sin01LeedPoints = [
  { id: "energy", max: 33 },
  { id: "human", max: 20 },
  { id: "water", max: 15 },
  { id: "transport", max: 14 },
  { id: "waste", max: 8 },
  { id: "practices", max: 10 },
] as const;
export type Sin01LeedCategory = (typeof sin01LeedPoints)[number]["id"];
export const sin01StateSchema = z
  .object({
    version: z.literal(1),
    installation: z
      .object({
        name: short,
        operator: short,
        location: short,
        contact: short,
        installedItKw: optionalNumber,
        floorAreaM2: optionalNumber,
        operationStart: short,
        dcType: short,
        tier: short,
        redundancy: short,
        tegeeNumber: short,
        tegeeExpiry: short,
        arcProjectId: short,
        leedVersion: z.enum(["v4.1", "v5"]),
        leedTarget: z.enum(["Certified", "Silver", "Gold", "Platinum"]),
        leedScoreDate: short,
        leedScoreSource: z.enum(["estimate", "arc"]),
        officialCertificateEvidenceId: short,
        euaPriceEur: optionalNumber,
        approvedFactorKgCo2PerLitre: optionalNumber,
        ceaScope: z.enum(["pending", "in_scope", "out_of_scope"]),
        note: text,
      })
      .strict(),
    months: z
      .array(sin01MonthSchema)
      .max(12)
      .refine(
        a => new Set(a.map(m => m.month)).size === a.length,
        "Duplicate month"
      ),
    leedScores: z
      .object({
        energy: z.number().min(0).max(33).nullable(),
        human: z.number().min(0).max(20).nullable(),
        water: z.number().min(0).max(15).nullable(),
        transport: z.number().min(0).max(14).nullable(),
        waste: z.number().min(0).max(8).nullable(),
        practices: z.number().min(0).max(10).nullable(),
      })
      .strict(),
    generators: z.array(sin01GeneratorSchema).max(200),
    fuelBatches: z.array(sin01FuelSchema).max(1000),
    checks: z.array(sin01CheckSchema).max(50),
    evidence: z.array(sin01EvidenceSchema).max(200),
  })
  .strict();
export type Sin01State = z.infer<typeof sin01StateSchema>;
export type Sin01Month = z.infer<typeof sin01MonthSchema>;
export type Sin01Generator = z.infer<typeof sin01GeneratorSchema>;
export type Sin01Fuel = z.infer<typeof sin01FuelSchema>;
export type Sin01Check = z.infer<typeof sin01CheckSchema>;
export type Sin01Evidence = z.infer<typeof sin01EvidenceSchema>;
export type Sin01Workspace = {
  projectId: number;
  projectCode: string;
  year: number;
  revision: number;
  updatedAt: number | null;
  updatedBy: string | null;
  canEdit: boolean;
  state: Sin01State;
};
export const sin01ChecklistIds = [
  "eed-measurements",
  "eed-report",
  "eed-publication",
  "leed-energy",
  "leed-refrigerants",
  "leed-purchasing",
  "leed-maintenance",
  "leed-air",
  "leed-tobacco",
  "leed-cleaning",
  "leed-transport-survey",
  "leed-comfort-survey",
  "leed-arc",
  "cele-scope",
  "cele-tegee",
  "cele-monitoring",
  "cele-verification",
  "cele-rea",
  "cele-register",
  "cele-surrender",
] as const;
export function emptySin01Month(month: number): Sin01Month {
  return {
    month,
    ...Object.fromEntries(sin01MonthlyFields.map(k => [k, null])),
    note: "",
  } as Sin01Month;
}
export function emptySin01State(): Sin01State {
  return {
    version: 1,
    installation: {
      name: "NEST — SIN01",
      operator: "Start Campus",
      location: "Sines, Portugal",
      contact: "",
      installedItKw: null,
      floorAreaM2: null,
      operationStart: "",
      dcType: "",
      tier: "",
      redundancy: "",
      tegeeNumber: "",
      tegeeExpiry: "",
      arcProjectId: "",
      leedVersion: "v4.1",
      leedTarget: "Gold",
      leedScoreDate: "",
      leedScoreSource: "estimate",
      officialCertificateEvidenceId: "",
      euaPriceEur: null,
      approvedFactorKgCo2PerLitre: null,
      ceaScope: "pending",
      note: "",
    },
    months: Array.from({ length: 12 }, (_, i) => emptySin01Month(i + 1)),
    leedScores: {
      energy: null,
      human: null,
      water: null,
      transport: null,
      waste: null,
      practices: null,
    },
    generators: [],
    fuelBatches: [],
    evidence: [],
    checks: sin01ChecklistIds.map(id => ({
      id,
      status: "todo",
      owner: "",
      dueDate: "",
      note: "",
      evidenceIds: [],
    })),
  };
}
