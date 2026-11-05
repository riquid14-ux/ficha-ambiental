import { describe, expect, it } from "vitest";
import {
  EMPTY_WASTE_FILTERS,
  filterWasteRecords,
  normaliseLer,
  parseTonnes,
  safeEgarUrl,
  summarizeWaste,
  wasteGaps,
  wasteHazard,
  wasteQuantity,
  type WasteRecord,
} from "../client/src/components/waste-decision/waste-model";
import {
  aggregateWasteMap,
  wasteMapRows,
} from "../client/src/components/waste-decision/WasteMapPreview";

const catalog = [
  { code: "80111", name: "Tintas", hazardous: true },
  { code: "170101", name: "Betão", hazardous: false },
];
const row = (overrides: Partial<WasteRecord> = {}): WasteRecord => ({
  id: 1,
  projectId: 10,
  subProjectId: 20,
  subProjectName: "Frente A",
  companyId: 30,
  parentCompanyId: 30,
  companyName: "EE",
  date: 1760000000000,
  egarId: "EGAR-01",
  egarLink: "https://example.test/egar/1",
  operator: "Transporte | Receção",
  lerCode: "170101",
  designation: "Betão",
  quantity: "2.500",
  destination: "recycled",
  month: 1,
  year: 2026,
  ...overrides,
});

describe("waste decision — quantities and actual provenance", () => {
  it("accepts plain non-negative decimal tonnes without mixing units", () => {
    expect(parseTonnes("2,500")).toBe(2.5);
    expect(parseTonnes(" 2.500 ")).toBe(2.5);
    for (const value of [
      "100 kg",
      "2t",
      "1e3",
      "2 tonnes",
      "",
      "-1",
      "1.2.3",
      null,
      undefined,
      Infinity,
    ])
      expect(parseTonnes(value)).toBeNull();
  });
  it("corrected zero prevails, while an invalid correction never silently falls back", () => {
    expect(wasteQuantity(row({ correctedQuantity: "0" }))).toEqual({
      value: 0,
      corrected: true,
    });
    expect(wasteQuantity(row({ correctedQuantity: "2 kg" }))).toEqual({
      value: null,
      corrected: true,
    });
    expect(wasteQuantity(row({ correctedQuantity: "" }))).toEqual({
      value: 2.5,
      corrected: false,
    });
  });
  it("excludes invalid quantities rather than conflating them with measured zero", () => {
    const result = summarizeWaste(
      [
        row(),
        row({ id: 2, quantity: "500 kg" }),
        row({ id: 3, correctedQuantity: "0" }),
      ],
      catalog
    );
    expect(result.total).toBe(2.5);
    expect(result.quantified).toBe(2);
    expect(result.invalid).toBe(1);
    expect(result.corrected).toBe(1);
    expect(result.records).toBe(3);
  });
  it("keeps unknown destinations separate from landfill, and uses no invented rates", () => {
    const result = summarizeWaste(
      [
        row({ quantity: "2", destination: null }),
        row({ id: 2, quantity: "3", destination: "landfill" }),
      ],
      catalog
    );
    expect(
      result.destinations.find(item => item.key === "unknown")?.total
    ).toBe(2);
    expect(
      result.destinations.find(item => item.key === "landfill")?.total
    ).toBe(3);
    expect(result).not.toHaveProperty("diversionRate");
    expect(result).not.toHaveProperty("confirmedQuantity");
  });
  it("shows catalogue hazard as a reference and preserves unclassified quantities", () => {
    expect(normaliseLer("08 01 11*")).toBe("080111");
    expect(wasteHazard(row({ lerCode: "080111" }), catalog)).toBe("hazardous");
    expect(wasteHazard(row({ lerCode: "999999" }), catalog)).toBe("unknown");
    const result = summarizeWaste(
      [
        row({ lerCode: "080111", quantity: "1" }),
        row({ id: 2, quantity: "2" }),
        row({ id: 3, lerCode: "999999", quantity: "3" }),
      ],
      catalog
    );
    expect([
      result.hazardous,
      result.nonhazardous,
      result.unclassified,
    ]).toEqual([1, 2, 3]);
  });
  it("never maps invalid periods into a random month or crashes", () => {
    const invalid = row({ month: 0 });
    const result = summarizeWaste([invalid], catalog);
    expect(result.total).toBe(2.5);
    expect(result.monthly.reduce((sum, month) => sum + month.total, 0)).toBe(0);
    expect(result.invalidPeriod).toBe(1);
    expect(
      filterWasteRecords([invalid], EMPTY_WASTE_FILTERS, catalog)
    ).toHaveLength(1);
    expect(
      filterWasteRecords(
        [invalid],
        { ...EMPTY_WASTE_FILTERS, fromMonth: "2" },
        catalog
      )
    ).toHaveLength(0);
  });
  it("identifies missing links without claiming document absence or validation", () => {
    expect(safeEgarUrl("javascript:alert(1)")).toBeNull();
    expect(safeEgarUrl("/local-document.pdf")).toBeNull();
    expect(safeEgarUrl("https://example.test/egar/1")).toBe(
      "https://example.test/egar/1"
    );
    expect(wasteGaps(row(), catalog)).toEqual([]);
    expect(
      wasteGaps(
        row({ operator: " | ", egarLink: null, companyId: null }),
        catalog
      )
    ).toEqual(
      expect.arrayContaining([
        "Operador em falta",
        "Ligação documental em falta",
        "Entidade não atribuída",
      ])
    );
  });
  it("applies all local filters only to the records already supplied by the API", () => {
    const records = [
      row(),
      row({
        id: 2,
        companyId: 31,
        companyName: "Parceiro",
        month: 4,
        lerCode: "080111",
        destination: "landfill",
        egarLink: null,
      }),
    ];
    expect(
      filterWasteRecords(
        records,
        {
          ...EMPTY_WASTE_FILTERS,
          company: "31",
          fromMonth: "3",
          toMonth: "5",
          hazard: "hazardous",
          destination: "landfill",
          quality: "document",
          search: "parceiro",
        },
        catalog
      ).map(item => item.id)
    ).toEqual([2]);
    expect(
      filterWasteRecords(
        records,
        { ...EMPTY_WASTE_FILTERS, company: "999" },
        catalog
      )
    ).toEqual([]);
    expect(
      filterWasteRecords(
        records,
        {
          ...EMPTY_WASTE_FILTERS,
          operator: "Transporte | Receção",
          ler: "170101",
          quality: "available",
        },
        catalog
      ).map(item => item.id)
    ).toEqual([1]);
  });
  it("Waste Map honors authorized input and multi-company selection without inventing missing cells", () => {
    const records = [
      row(),
      row({ id: 2, companyId: 31, month: 2, correctedQuantity: "0" }),
      row({ id: 3, quantity: "100kg", companyId: 31 }),
      row({ id: 4, month: 13 }),
    ];
    expect(wasteMapRows(records, [31]).map(item => item.id)).toEqual([2, 3]);
    const map = aggregateWasteMap(records);
    expect(map).toHaveLength(1);
    expect(map[0].total).toBe(2.5);
    expect(map[0].months).toEqual({ 1: 2.5, 2: 0 });
    expect(map[0].months[3]).toBeUndefined();
    expect(map[0].records).toBe(2);
  });
});
