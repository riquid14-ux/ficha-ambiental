import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  EMPTY_WASTE_TREATMENT,
  buildWasteTreatmentStored,
  readWasteTreatment,
  wasteTreatmentInputSchema,
  parseWastePercentage,
  canWriteWasteTreatmentRecord,
  canReadWasteTreatmentRecord,
  type WasteTreatmentInput,
} from "../shared/waste-treatment";
import {
  summarizeWasteTreatment,
  type WasteTreatmentRecord,
} from "../client/src/components/waste-decision/waste-treatment-model";
import { appendWasteTreatmentSheet } from "../client/src/components/waste-decision/waste-treatment-export";
import {
  EMPTY_WASTE_FILTERS,
  filterWasteRecords,
} from "../client/src/components/waste-decision/waste-model";
const values = (
  overrides: Partial<WasteTreatmentInput> = {}
): WasteTreatmentInput => ({ ...EMPTY_WASTE_TREATMENT, ...overrides });
const row = (
  id: number,
  overrides: Partial<WasteTreatmentRecord> = {}
): WasteTreatmentRecord => ({
  id,
  projectId: 10,
  companyId: 20,
  parentCompanyId: 20,
  createdBy: 30,
  lerCode: "170101",
  month: 1,
  year: 2026,
  quantity: "10",
  correctedQuantity: "2",
  destination: "recycled",
  ...overrides,
});
const stored = (v: Partial<WasteTreatmentInput>) =>
  buildWasteTreatmentStored(values(v), 30, 1, 1800000000000);

describe("waste treatment — explicit percentages only", () => {
  it("keeps blanks unknown and zero explicit, accepts comma decimals and rejects coercion", () => {
    expect(parseWastePercentage("")).toBeNull();
    expect(parseWastePercentage("  ")).toBeNull();
    expect(parseWastePercentage("0")).toBe(0);
    expect(parseWastePercentage("12,5")).toBe(12.5);
    for (const input of [
      "NaN",
      "Infinity",
      "1e2",
      "50%",
      "-1",
      "101",
      "1.2.3",
      "1,000.00",
    ])
      expect(parseWastePercentage(input)).toBe("invalid");
    expect(wasteTreatmentInputSchema.parse(values()).recycling).toBeNull();
    expect(
      wasteTreatmentInputSchema.safeParse(values({ recycling: NaN })).success
    ).toBe(false);
    expect(
      wasteTreatmentInputSchema.safeParse(values({ recycling: Infinity }))
        .success
    ).toBe(false);
    expect(
      wasteTreatmentInputSchema.safeParse(values({ recycling: -1 })).success
    ).toBe(false);
    expect(
      wasteTreatmentInputSchema.safeParse({ ...values(), recycling: "50" })
        .success
    ).toBe(false);
  });
  it("allows partial shares but not totals above 100 or fabricated complete zeros", () => {
    expect(
      wasteTreatmentInputSchema.safeParse(values({ recycling: 70 })).success
    ).toBe(true);
    expect(
      wasteTreatmentInputSchema.safeParse(
        values({ recycling: 70, landfillDisposal: 31 })
      ).success
    ).toBe(false);
    expect(
      wasteTreatmentInputSchema.safeParse(
        values({ recycling: 100, complete: true })
      ).success
    ).toBe(false);
    expect(
      wasteTreatmentInputSchema.safeParse(
        values({
          recycling: 100,
          landfillDisposal: 0,
          incineration: 0,
          other: 0,
          complete: true,
        })
      ).success
    ).toBe(true);
    expect(
      wasteTreatmentInputSchema.safeParse(
        values({
          recycling: 99,
          landfillDisposal: 0,
          incineration: 0,
          other: 0,
          complete: true,
        })
      ).success
    ).toBe(false);
  });
  it("records energy recovery independently without deriving shares from operations", () => {
    expect(
      wasteTreatmentInputSchema.safeParse(
        values({ incinerationContext: "energy_recovery" })
      ).success
    ).toBe(false);
    const summary = summarizeWasteTreatment([
      row(1, {
        treatmentBreakdown: stored({
          recycling: 20,
          landfillDisposal: 10,
          incineration: 30,
          incinerationContext: "energy_recovery",
        }),
      }),
    ]);
    expect(summary.energyRecoveryWeight).toBeCloseTo(0.6);
    expect(summary.allocatedWeight).toBeCloseTo(1.2);
    expect(summary.unknownWeight).toBeCloseTo(0.8);
  });
  it("does not infer from recycled / R13 and has no rate for unknown or empty scopes", () => {
    const summary = summarizeWasteTreatment([row(1)]);
    expect(summary.withValues).toBe(0);
    expect(summary.unknownWeight).toBe(2);
    expect(
      summary.categories.every(
        c => c.weightedPercent === null && c.records === 0
      )
    ).toBe(true);
    expect(
      summarizeWasteTreatment([]).categories.every(
        c => c.weightedPercent === null
      )
    ).toBe(true);
  });
  it("uses effective corrected weight and category-specific known coverage, not arithmetic mean", () => {
    const summary = summarizeWasteTreatment([
      row(1, { treatmentBreakdown: stored({ recycling: 100 }) }),
      row(2, {
        quantity: "100",
        correctedQuantity: "8",
        treatmentBreakdown: stored({ recycling: 0, landfillDisposal: 25 }),
      }),
      row(3, { correctedQuantity: "10" }),
    ]);
    expect(summary.finalWeight).toBe(20);
    expect(summary.categories[0]).toMatchObject({
      tonnes: 2,
      knownWeight: 10,
      weightedPercent: 20,
    });
    expect(summary.categories[1]).toMatchObject({
      tonnes: 2,
      knownWeight: 8,
      weightedPercent: 25,
    });
    expect(summary.unknownWeight).toBe(16);
  });
  it("corrected zero prevails and invalid corrections never fall back to original", () => {
    const summary = summarizeWasteTreatment([
      row(1, {
        correctedQuantity: "0",
        treatmentBreakdown: stored({ recycling: 100 }),
      }),
      row(2, {
        correctedQuantity: "20 kg",
        treatmentBreakdown: stored({ recycling: 100 }),
      }),
    ]);
    expect(summary.finalWeight).toBe(0);
    expect(summary.invalidWeight).toBe(1);
    expect(summary.categories[0].weightedPercent).toBeNull();
  });
  it("deduplicates database records but not two separate records sharing an e-GAR number", () => {
    const a = row(1, {
      egarId: "SYNTH-SAME",
      treatmentBreakdown: stored({ recycling: 50 }),
    });
    const b = row(2, {
      egarId: "SYNTH-SAME",
      treatmentBreakdown: stored({ recycling: 50 }),
    });
    const summary = summarizeWasteTreatment([a, a, b]);
    expect(summary.records).toBe(2);
    expect(summary.finalWeight).toBe(4);
    expect(summary.categories[0].tonnes).toBe(2);
  });
  it("retains project/company/LER filters supplied before aggregation", () => {
    const rows = [
      row(1, { treatmentBreakdown: stored({ recycling: 50 }) }),
      row(2, {
        companyId: 21,
        lerCode: "080111",
        treatmentBreakdown: stored({ recycling: 90 }),
      }),
    ];
    const filtered = filterWasteRecords(
      rows,
      { ...EMPTY_WASTE_FILTERS, company: "20", ler: "170101" },
      []
    );
    expect(summarizeWasteTreatment(filtered).records).toBe(1);
    expect(
      summarizeWasteTreatment(filtered).categories[0].weightedPercent
    ).toBe(50);
  });
  it("rejects malformed stored data without showing invented zeros", () => {
    expect(readWasteTreatment("invalid")).toBeNull();
    const summary = summarizeWasteTreatment([
      row(1, { treatmentBreakdown: { values: { recycling: 100 } } }),
    ]);
    expect(summary.invalidBreakdown).toBe(1);
    expect(summary.withValues).toBe(0);
    expect(summary.categories[0].weightedPercent).toBeNull();
    expect(
      readWasteTreatment(JSON.stringify(stored({ recycling: 50 })))?.values
        .recycling
    ).toBe(50);
  });
  it("strict write scope: EE reads partner network but only writes author/company records", () => {
    const record = row(1);
    expect(
      canWriteWasteTreatmentRecord({ id: 90, role: "admin" }, record as any)
    ).toBe(true);
    expect(
      canWriteWasteTreatmentRecord({ id: 90, role: "dono_obra" }, record as any)
    ).toBe(true);
    expect(
      canWriteWasteTreatmentRecord(
        { id: 90, role: "ee", companyId: 20 },
        record as any
      )
    ).toBe(true);
    const partner = row(2, {
      companyId: 21,
      parentCompanyId: 20,
      createdBy: 31,
    });
    expect(
      canReadWasteTreatmentRecord(
        { id: 30, role: "ee", companyId: 20 },
        partner as any
      )
    ).toBe(true);
    expect(
      canWriteWasteTreatmentRecord(
        { id: 30, role: "ee", companyId: 20 },
        partner as any
      )
    ).toBe(false);
    expect(
      canWriteWasteTreatmentRecord(
        { id: 31, role: "ee_partner", companyId: 21 },
        partner as any
      )
    ).toBe(true);
    expect(
      canWriteWasteTreatmentRecord(
        { id: 31, role: "ee_partner", companyId: 22 },
        partner as any
      )
    ).toBe(false);
    for (const role of ["raa", "rap", "observador", "pm"])
      expect(
        canWriteWasteTreatmentRecord(
          { id: 30, role, companyId: 20 },
          record as any
        )
      ).toBe(false);
    expect(
      canWriteWasteTreatmentRecord(
        { id: 30, role: "ee", companyId: 99 },
        record as any
      )
    ).toBe(false);
  });
  it("exports blank unknown shares and explicit zero as distinct cells", () => {
    const book = new ExcelJS.Workbook();
    appendWasteTreatmentSheet(
      book,
      [row(1, { treatmentBreakdown: stored({ recycling: 0 }) }), row(2)],
      "en"
    );
    const sheet = book.getWorksheet("Treatment breakdown")!;
    expect(sheet.getCell("E2").value).toBe(2);
    expect(sheet.getCell("F2").value).toBe(0);
    expect(sheet.getCell("G2").value).toBeNull();
    expect(sheet.getCell("F3").value).toBeNull();
  });
});
