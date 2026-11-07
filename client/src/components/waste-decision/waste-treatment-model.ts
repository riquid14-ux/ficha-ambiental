import { wasteQuantity, type WasteRecord } from "./waste-model";
import {
  WASTE_TREATMENT_KEYS,
  hasWasteTreatmentValues,
  readWasteTreatment,
  type WasteTreatmentKey,
} from "@shared/waste-treatment";

export type WasteTreatmentRecord = WasteRecord & {
  treatmentBreakdown?: unknown;
};
export function summarizeWasteTreatment(rows: WasteTreatmentRecord[]) {
  const categories = Object.fromEntries(
    WASTE_TREATMENT_KEYS.map(key => [
      key,
      {
        key,
        tonnes: 0,
        knownWeight: 0,
        records: 0,
        weightedPercent: null as number | null,
      },
    ])
  ) as Record<
    WasteTreatmentKey,
    {
      key: WasteTreatmentKey;
      tonnes: number;
      knownWeight: number;
      records: number;
      weightedPercent: number | null;
    }
  >;
  let finalWeight = 0,
    quantified = 0,
    invalidWeight = 0,
    withValues = 0,
    complete = 0,
    invalidBreakdown = 0;
  let allocatedWeight = 0,
    unknownWeight = 0,
    explicitOtherWeight = 0;
  let energyRecoveryWeight = 0,
    incinerationDisposalWeight = 0,
    incinerationContextUnknownWeight = 0;
  const incinerationContextRecords = { energyRecovery: 0, disposal: 0, unknown: 0 };
  const seen = new Set<string>();
  for (const row of rows) {
    // Database record, not textual e-GAR number: two different e-GAR rows may share a number.
    const key = `${row.projectId ?? "scope"}:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const stored = readWasteTreatment(row.treatmentBreakdown);
    if (row.treatmentBreakdown != null && !stored) invalidBreakdown++;
    const values = stored?.values;
    if (values && hasWasteTreatmentValues(values)) withValues++;
    if (values?.complete) complete++;
    const weight = wasteQuantity(row).value;
    if (weight === null) {
      invalidWeight++;
      continue;
    }
    quantified++;
    finalWeight += weight;
    let rowAllocated = 0;
    if (values) {
      for (const field of WASTE_TREATMENT_KEYS) {
        const percent = values[field];
        if (percent === null) continue;
        const category = categories[field];
        const mass = (weight * percent) / 100;
        category.records++;
        category.knownWeight += weight;
        category.tonnes += mass;
        rowAllocated += mass;
      }
      explicitOtherWeight += (weight * (values.other ?? 0)) / 100;
      if (values.incineration !== null && values.incineration > 0) {
        const incinerated = (weight * values.incineration) / 100;
        if (values.incinerationContext === "energy_recovery") {
          energyRecoveryWeight += incinerated;
          incinerationContextRecords.energyRecovery++;
        } else if (values.incinerationContext === "disposal") {
          incinerationDisposalWeight += incinerated;
          incinerationContextRecords.disposal++;
        } else {
          incinerationContextUnknownWeight += incinerated; // mixed has no proven sub-split
          incinerationContextRecords.unknown++;
        }
      }
    }
    allocatedWeight += rowAllocated;
    unknownWeight += Math.max(0, weight - rowAllocated);
  }
  for (const category of Object.values(categories)) {
    category.weightedPercent =
      category.knownWeight > 0
        ? (100 * category.tonnes) / category.knownWeight
        : null;
  }
  return {
    records: seen.size,
    finalWeight,
    quantified,
    invalidWeight,
    withValues,
    complete,
    invalidBreakdown,
    allocatedWeight,
    unknownWeight,
    explicitOtherWeight,
    energyRecoveryWeight,
    incinerationDisposalWeight,
    incinerationContextUnknownWeight,
    incinerationContextRecords,
    categories: WASTE_TREATMENT_KEYS.map(key => categories[key]),
  };
}
