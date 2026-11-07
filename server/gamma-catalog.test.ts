import { describe, expect, it } from "vitest";
import sourceJson from "./gamma-workbook-source.json";
import {
  gammaPublicWorkbook,
  gammaSourceDocument,
  gammaDocumentWorkbook,
  validateGammaRecordPatch,
} from "./gamma-data";
import {
  GAMMA_APPLICATION_FIELDS,
  GAMMA_MODULES,
  deriveGammaWorkbook,
  type GammaWorkbook,
} from "../shared/gamma-workbook";
import {
  gammaCatalogueLabel,
  gammaDisplayValue,
} from "../shared/gamma-catalog";
import {
  chapterCoverage,
  displayCell,
  filterRows,
  recordCoverage,
  sectionModule,
} from "../client/src/components/gamma/gamma-ui-model";
const source = sourceJson as unknown as GammaWorkbook;
const find = (workbook: GammaWorkbook, id: string) =>
  workbook.sections.find(section => section.id === id)!;

describe("Gamma bilingual catalogue and recovered workbook metadata", () => {
  it("preserves all 21 sheets, 31 sections and every column/value without exposing raw source or template records", () => {
    const before = JSON.stringify(source);
    const workbook = gammaPublicWorkbook(source);
    expect(GAMMA_MODULES).toHaveLength(21);
    expect(new Set(workbook.sections.map(sectionModule))).toEqual(
      new Set(GAMMA_MODULES.map(module => module.id))
    );
    expect(workbook.sections).toHaveLength(source.sections.length);
    for (const section of source.sections) {
      const visible = find(workbook, section.id);
      expect(visible.columns.map(column => column.key)).toEqual(
        section.columns.map(column => column.key)
      );
      expect(visible.rows.map(row => row.values)).toEqual(
        section.rows.map(row => row.values)
      );
      expect(visible.templateRows).toBeUndefined();
    }
    expect(workbook.sourceSheets).toBeUndefined();
    expect(JSON.stringify(source)).toBe(before);
  });
  it("provides all 52 application fields and every source guidance in Portuguese and English", () => {
    const workbook = gammaPublicWorkbook(source);
    const fields = workbook.rules!.applicationFields!;
    expect(fields.map(field => field.key)).toEqual(
      GAMMA_APPLICATION_FIELDS.map(field => field.key)
    );
    expect(find(workbook, "application").columns).toHaveLength(52);
    for (const field of fields) {
      if (field.key !== "field_14")
        expect(field.label.pt).not.toBe(field.label.en);
      expect(field.label.en).toBe(
        source.rules!.applicationFields!.find(
          original => original.key === field.key
        )!.label.en
      );
      if (field.guidance) {
        expect(field.guidance.pt).not.toContain(
          "Fonte Excel WIP (texto original EN)"
        );
        expect(field.guidance.pt.length).toBeGreaterThan(0);
        expect(field.guidance.en).toBe(
          source.rules!.applicationFields!.find(
            original => original.key === field.key
          )!.guidance!.en
        );
      }
    }
    expect(
      fields.find(field => field.key === "field_64")!.originalSection
    ).toBe("D");
    expect(
      fields.find(field => field.key === "field_31")!.guidance!.pt
    ).toContain("150 palavras");
  });
  it("recovers 19 bilingual support suggestions, never placeholder support or applications", () => {
    const workbook = gammaPublicWorkbook(source);
    expect(workbook.rules!.supportTemplates).toHaveLength(19);
    for (const template of workbook.rules!.supportTemplates!) {
      expect(template.label.pt).not.toBe(template.label.en);
      expect(template.support.pt).not.toBe(template.support.en);
      expect(Object.keys(template).sort()).toEqual(
        template.criterionId
          ? ["criterionId", "id", "label", "phase", "support"]
          : ["id", "label", "phase", "support"]
      );
    }
    expect(find(workbook, "support-plan").rows).toEqual([]);
    expect(find(workbook, "application").rows).toEqual([]);
  });
  it("localizes all catalogue choices while retaining canonical values for patch validation", () => {
    const workbook = gammaPublicWorkbook(source);
    for (const section of workbook.sections)
      for (const column of section.columns)
        for (const option of column.options ?? []) {
          if (
            /^\d+$/.test(option) ||
            ["Sines", "Santiago do Cacém"].includes(option)
          )
            continue;
          expect(
            gammaCatalogueLabel(option, "pt"),
            `${section.id}/${column.key}/${option}`
          ).not.toBe(option);
          expect(gammaCatalogueLabel(option, "en")).toBe(option);
        }
    const application = find(source, "application");
    expect(
      validateGammaRecordPatch(application, { field_18: "Education" })
    ).toEqual({ field_18: "Education" });
    expect(() =>
      validateGammaRecordPatch(application, { field_18: "Educação" })
    ).toThrow();
  });
  it("localizes every textual question/eligibility/criterion reference cell except IDs, preserving user edits verbatim", () => {
    const workbook = gammaPublicWorkbook(source);
    for (const id of [
      "question-bank",
      "assessment-eligibility",
      "assessment-criteria",
    ]) {
      const section = find(workbook, id);
      for (const row of section.rows)
        for (const [key, value] of Object.entries(row.values)) {
          if (typeof value !== "string" || key === "A" || value === "—")
            continue;
          expect(
            row.displayLabels?.[key],
            `${id}/${row.id}/${key}`
          ).toBeDefined();
          expect(gammaDisplayValue(row, key, "pt", value)).not.toBe(value);
          expect(gammaDisplayValue(row, key, "en", value)).toBe(value);
        }
    }
    const document = gammaSourceDocument(source);
    document.sections["question-bank"][0].values.D =
      "My custom English question, not a catalogue value";
    const edited = gammaPublicWorkbook(gammaDocumentWorkbook(source, document));
    const row = find(edited, "question-bank").rows[0];
    expect(row.displayLabels?.D).toBeUndefined();
    expect(gammaDisplayValue(row, "D", "pt", row.values.D)).toBe(
      document.sections["question-bank"][0].values.D
    );
    const column = find(edited, "question-bank").columns.find(
      column => column.key === "D"
    )!;
    expect(
      displayCell(
        { id: "user", values: { D: "Education" } },
        { ...column, type: "status" },
        "pt"
      )
    ).toBe("Education");
  });
  it("searches localized catalogue labels and distinguishes zero, missing, unconfirmed and pending formula values", () => {
    const workbook = gammaPublicWorkbook(source);
    const section = find(workbook, "lists");
    expect(filterRows(section, "educação", "", "", "pt")).toHaveLength(1);
    expect(filterRows(section, "education", "", "", "en")).toHaveLength(1);
    const application = find(workbook, "application");
    const row = {
      id: "synthetic-not-persisted",
      values: { field_23: 0, field_9: "   ", field_60: "To be confirmed" },
    };
    const coverage = recordCoverage(application, row);
    expect(coverage.filled).toBe(2);
    expect(coverage.unconfirmed).toBe(1);
    expect(coverage.pending).toBe(2);
    expect(coverage.missingKeys).toContain("field_9");
    expect(coverage.missingKeys).not.toContain("field_23");
    expect(coverage.missingKeys).not.toContain("field_25");
    expect(chapterCoverage(workbook, "application").records).toBe(0);
    expect(chapterCoverage(workbook, "assessment").available).toBe(true);
  });
  it("keeps display metadata outside the stored schema and leaves source/calculation values stable", () => {
    const document = gammaSourceDocument(source);
    expect(JSON.stringify(document)).not.toContain("displayLabels");
    expect(JSON.stringify(document)).not.toContain("supportTemplates");
    const derived = deriveGammaWorkbook(source, "2026-11-07");
    const visible = gammaPublicWorkbook(derived);
    expect(visible.calculation).toEqual(derived.calculation);
    expect(gammaCatalogueLabel("por calcular", "en")).toBe(
      "Pending calculation"
    );
  });
});
