import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import {
  WORKSHOP_SEED,
  WORKSHOP_ENUMS,
  WORKSHOP_THEMES,
  WORKSHOP_COLUMNS,
  WORKSHOP_REFERENCES,
  workshopRowsSchema,
  summarizeWorkshop,
  filterWorkshop,
  workshopOrigin,
} from "../shared/project-standards-workshop";
import {
  importWorkshopFile,
  exportWorkshopCsv,
  exportWorkshopExcel,
} from "./project-standards-workshop-files";
const expected = [
  [0, 1, 0, 1, 0, 2],
  [0, 3, 1, 1, 1, 6],
  [0, 1, 0, 1, 4, 6],
  [0, 0, 0, 1, 1, 2],
  [0, 0, 0, 2, 0, 2],
  [0, 1, 0, 1, 2, 4],
  [0, 1, 0, 2, 0, 3],
  [0, 2, 0, 1, 0, 3],
  [0, 1, 0, 1, 1, 3],
  [0, 1, 0, 1, 4, 6],
  [0, 1, 0, 3, 1, 5],
  [1, 0, 0, 2, 0, 3],
  [0, 0, 0, 0, 2, 2],
];
describe("workshop seed acceptance", () => {
  it("contains exactly 47 unique source rows in 13 valid themes", () => {
    expect(WORKSHOP_SEED).toHaveLength(47);
    expect(new Set(WORKSHOP_SEED.map(row => row.id)).size).toBe(47);
    expect(new Set(WORKSHOP_SEED.map(row => row.theme)).size).toBe(13);
  });
  it("reproduces every workshop summary cell and 1/12/1/17/16 totals", () => {
    const summary = summarizeWorkshop(WORKSHOP_SEED);
    expect(
      summary.map(group => [
        ...WORKSHOP_ENUMS.gapStatus.map(status => group.counts[status]),
        group.total,
      ])
    ).toEqual(expected);
    expect(
      WORKSHOP_ENUMS.gapStatus.map(
        status => WORKSHOP_SEED.filter(row => row.gapStatus === status).length
      )
    ).toEqual([1, 12, 1, 17, 16]);
  });
  it("recalculates recorded states only after a human edit", () => {
    const rows = structuredClone(WORKSHOP_SEED);
    rows.find(row => row.id === "EN-01")!.gapStatus = "Aligned";
    const energy = summarizeWorkshop(rows).find(
      group => group.theme === "Energy & efficiency"
    )!;
    expect(energy.counts.Aligned).toBe(1);
    expect(energy.counts.Gap).toBe(2);
  });
  it.each([
    "gapStatus",
    "stageFixed",
    "lead",
    "cluster",
    "sin04",
    "sin05",
    "sin06",
    "sin07",
    "theme",
  ])("rejects unknown %s enum", key => {
    const rows = structuredClone(WORKSHOP_SEED);
    (rows[0] as any)[key] = "invented";
    expect(() => workshopRowsSchema.parse(rows)).toThrow();
  });
  it("rejects duplicate IDs and preserves null source cells", () => {
    expect(() =>
      workshopRowsSchema.parse([...WORKSHOP_SEED, WORKSHOP_SEED[0]])
    ).toThrow();
    expect(WORKSHOP_SEED[0].sin05).toBeNull();
    expect(WORKSHOP_SEED[0].leedRequirements).toBeNull();
  });
  it("filters theme, lead and building without interpreting the client text", () => {
    expect(
      filterWorkshop(WORKSHOP_SEED, { theme: "Energy & efficiency" }).map(
        row => row.id
      )
    ).toEqual(["EN-01", "EN-02", "EN-03", "EN-04", "EN-05", "EN-06"]);
    expect(filterWorkshop(WORKSHOP_SEED, { lead: "DnD" })).toHaveLength(30);
    expect(
      filterWorkshop(WORKSHOP_SEED, {
        building: "sin04",
        buildingState: "Core",
      })
    ).toHaveLength(45);
    expect(filterWorkshop(WORKSHOP_SEED, { building: "sin05" })).toHaveLength(
      1
    );
  });
  it("loads 21 references, each linked to valid theme codes", () => {
    expect(WORKSHOP_REFERENCES).toHaveLength(21);
    for (const ref of WORKSHOP_REFERENCES) {
      expect(ref.themes.length).toBeGreaterThan(0);
      expect(ref.themes.every(theme => WORKSHOP_THEMES.includes(theme))).toBe(
        true
      );
    }
  });
  it.each(["SIN02", "SIN04", "SIN05", "SIN06", "SIN07"])(
    "source copy for %s is only a proposal, never Orange applicability",
    code => {
      expect(workshopOrigin(code)).toMatchObject({
        status: "PROPOSTA",
        sourceProject: "SIN04",
        targetProject: code,
        humanReviewRequired: true,
        clientScope: "SIN04_ONLY_SOURCE_NOT_APPLICABILITY",
      });
    }
  );
  it("round-trips CSV with 18 columns, source prose and null cells", async () => {
    const csv = exportWorkshopCsv(WORKSHOP_SEED);
    expect(csv.split(/\r?\n/)[0].split(",")).toHaveLength(18);
    expect(await importWorkshopFile("csv", csv)).toEqual(WORKSHOP_SEED);
    expect(WORKSHOP_COLUMNS).toHaveLength(18);
  });
  it("round-trips actual Excel Matrix header row 4 and source data row 5", async () => {
    const bytes = await exportWorkshopExcel(WORKSHOP_SEED);
    expect(await importWorkshopFile("xlsx", bytes.toString("base64"))).toEqual(
      WORKSHOP_SEED
    );
  });
  it("imports the supplied original workbook and CSV exactly as the JSON seed", async () => {
    const folder = "/home/ubuntu/nov08-user-spec/02_matriz_standards/";
    if (!existsSync(folder)) return;
    expect(
      await importWorkshopFile(
        "csv",
        readFileSync(folder + "matrix_seed.csv", "utf8")
      )
    ).toEqual(WORKSHOP_SEED);
    expect(
      await importWorkshopFile(
        "xlsx",
        readFileSync(
          folder + "SIN04-07_Construction_Requirements_Workshop_v0.1.xlsx"
        ).toString("base64")
      )
    ).toEqual(WORKSHOP_SEED);
  });
  it("rejects malformed CSV, extra columns, wrong headers and oversize uploads", async () => {
    await expect(importWorkshopFile("csv", '"id,theme')).rejects.toThrow();
    await expect(importWorkshopFile("csv", "id,theme\nx,y")).rejects.toThrow();
    await expect(
      importWorkshopFile("csv", "a".repeat(2 * 1024 * 1024 + 1))
    ).rejects.toThrow();
    await expect(
      importWorkshopFile("xlsx", Buffer.from("not a zip").toString("base64"))
    ).rejects.toThrow();
  });
  it("safely escapes spreadsheet formula prefixes and round-trips the literal source", async () => {
    const rows = structuredClone(WORKSHOP_SEED);
    rows[0].decisionNextStep = '=HYPERLINK("https://example.com")';
    const csv = exportWorkshopCsv(rows);
    expect(csv).toContain("'=HYPERLINK");
    expect(await importWorkshopFile("csv", csv)).toEqual(rows);
  });
});
