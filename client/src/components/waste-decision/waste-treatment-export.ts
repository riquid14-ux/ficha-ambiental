import type ExcelJS from "exceljs";
import {
  WASTE_TREATMENT_KEYS,
  readWasteTreatment,
} from "@shared/waste-treatment";
import { wasteQuantity } from "./waste-model";
import {
  summarizeWasteTreatment,
  type WasteTreatmentRecord,
} from "./waste-treatment-model";

/** Dedicated supplementary sheet; never replaces historical declared-destination totals. */
export function appendWasteTreatmentSheet(
  workbook: ExcelJS.Workbook,
  records: WasteTreatmentRecord[],
  language: string
) {
  const en = language === "en";
  const sheet = workbook.addWorksheet(
    en ? "Treatment breakdown" : "Repartição tratamento"
  );
  sheet.addRow(
    en
      ? [
          "Database record ID",
          "e-GAR",
          "LER",
          "Entity",
          "Final / corrected quantity (t)",
          "Recycling (%)",
          "Landfill / disposal excluding incineration (%)",
          "Incineration (%)",
          "Other (%)",
          "Complete",
          "Incineration context",
          "Evidence reference",
          "Revision",
        ]
      : [
          "ID registo BD",
          "e-GAR",
          "LER",
          "Entidade",
          "Quantidade final / corrigida (t)",
          "Reciclagem (%)",
          "Aterro / eliminação sem incineração (%)",
          "Incineração (%)",
          "Outro (%)",
          "Completa",
          "Contexto incineração",
          "Referência de evidência",
          "Revisão",
        ]
  );
  const seen = new Set<string>();
  for (const row of records) {
    const key = `${row.projectId ?? "scope"}:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const stored = readWasteTreatment(row.treatmentBreakdown);
    sheet.addRow([
      row.id,
      row.egarId ?? "",
      row.lerCode,
      row.companyName ?? "",
      wasteQuantity(row).value,
      ...WASTE_TREATMENT_KEYS.map(field => stored?.values[field] ?? null),
      stored
        ? stored.values.complete
          ? en
            ? "Yes"
            : "Sim"
          : en
            ? "No"
            : "Não"
        : null,
      stored?.values.incinerationContext ?? null,
      stored?.values.evidenceReference ?? null,
      stored?.revision ?? null,
    ]);
  }
  sheet.addRow([]);
  sheet.addRow([
    en ? "Blank percentage" : "Percentagem vazia",
    en
      ? "Unknown, not measured zero. No value inferred from destination / R13."
      : "Desconhecida, não zero medido. Sem inferência por destino / R13.",
  ]);
  sheet.addRow([
    en ? "Basis" : "Base",
    en
      ? "Effective final tonnes; corrected quantity prevails, including zero. No initial quantity is used."
      : "Toneladas finais efetivas; quantidade corrigida prevalece, incluindo zero. Sem uso de quantidade inicial.",
  ]);
  const summary = summarizeWasteTreatment(records);
  sheet.addRow([]);
  sheet.addRow(
    en
      ? [
          "Category",
          "Allocated mass (t)",
          "Weight with explicit share (t)",
          "Weighted percentage (%)",
        ]
      : [
          "Categoria",
          "Massa atribuída (t)",
          "Massa com percentagem explícita (t)",
          "Percentagem ponderada (%)",
        ]
  );
  for (const category of summary.categories)
    sheet.addRow([
      category.key,
      category.records ? category.tonnes : null,
      category.records ? category.knownWeight : null,
      category.weightedPercent,
    ]);
  sheet.addRow([
    en ? "Unallocated / unknown (t)" : "Por atribuir / desconhecida (t)",
    summary.quantified ? summary.unknownWeight : null,
  ]);
  sheet.addRow([
    en ? "Coverage" : "Cobertura",
    en
      ? "Each rate uses only records with an explicit category value. Do not add rates with different denominators."
      : "Cada taxa usa apenas registos com valor explícito na categoria. Não somar taxas com denominadores diferentes.",
  ]);
  sheet.addRow([
    en ? "Invalid quantity excluded" : "Quantidade inválida excluída",
    summary.invalidWeight,
  ]);
  sheet.addRow([
    en ? "Invalid stored breakdown" : "Repartição guardada inválida",
    summary.invalidBreakdown,
  ]);
  sheet.columns = Array.from({ length: 13 }, (_, i) => ({
    width: i === 1 ? 44 : i === 11 ? 55 : 24,
  }));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}
