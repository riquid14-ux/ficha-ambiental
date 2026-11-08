import { describe, expect, it } from "vitest";
import { materialRequirementSheet } from "../shared/leed-material-requirement-sheet";
import { materialScanPreview } from "../shared/leed-material-scan-preview";
import { LEED_MATERIAL_GUIDES } from "../shared/leed-material-guides";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import type { ProcurementCredit } from "../shared/leed-material-procurement";
import { buildLeedExpectedChecks } from "./leed-material-analysis";

const v4 = "LEED v4 BD+C: Data Centers";
const v41 = "LEED v4.1 BD+C: Data Centers";
const certificationId = 12;
const credit = (
  id: number,
  title: string,
  requirements: string | null,
  extra: Partial<ProcurementCredit> = {}
): ProcurementCredit => ({
  id,
  title,
  requirements,
  certificationId,
  sourceEvidenceUrl: `https://www.usgbc.org/credits/project-${id}`,
  ...extra,
});
const supplierRows = (
  categoryId: string,
  version = v4,
  language: "pt" | "en" = "en"
) =>
  materialRequirementSheet(
    categoryId,
    version,
    [],
    certificationId,
    language
  ).rows.filter(row => row.kind !== "project");

describe("material requirement sheet: presentation of existing resolver only", () => {
  it.each(["pt", "en"] as const)(
    "concrete gives four concise sourced supplier parameters in %s",
    language => {
      const sheet = materialRequirementSheet(
        "concrete",
        v4,
        [],
        certificationId,
        language
      );
      expect(sheet.rows).toHaveLength(4);
      const product = sheet.rows.find(row => row.id.endsWith(":product-spec"))!;
      const epd = sheet.rows.find(row => row.id.endsWith(":epd"))!;
      const recycled = sheet.rows.find(row => row.id.endsWith(":recycled"))!;
      const gwp = sheet.rows.find(row => row.id.endsWith(":gwp"))!;
      expect(product.kind).toBe("project_spec");
      expect(product.expected).toMatch(
        /especificação do projeto|project specification/
      );
      expect(product.expected).not.toMatch(/\bC\d{2}\/?\d*\b/);
      expect(epd.expected).toMatch(/Tipo III|Type III/);
      expect(epd.expected).toContain("ISO 14025");
      expect(epd.expected).toContain("EN 15804");
      expect(epd.expected).toContain("ISO 21930");
      expect(epd.expected).toMatch(
        /verificação independente|independent verification/
      );
      expect(epd.checkIds).toEqual([
        "concrete:epd-standard-verification-and-validity",
        "concrete:epd-product-and-plant-coverage",
      ]);
      expect(recycled.expected).toMatch(
        /pré e pós-consumo|pre- and post-consumer/
      );
      expect(recycled.expected).toMatch(/massa|mass/);
      expect(recycled.expected).not.toMatch(/\d+\s*%/);
      expect(gwp.expected).toContain("A1–A3");
      expect(gwp.expected).toMatch(/unidade declarada|declared unit/);
      expect(gwp.expected).not.toMatch(/[≤<>]|maximum|máximo|ceiling|teto/i);
      expect(
        sheet.rows.every(
          row =>
            row.expected.length < 360 &&
            row.document.length < 180 &&
            row.sourceUrl &&
            row.fullText
        )
      ).toBe(true);
      expect(sheet.hasProjectRequirements).toBe(false);
      expect(sheet.missing.noProjectRequirements).toBe(true);
      expect(sheet.allChecks.length).toBeGreaterThan(sheet.rows.length);
    }
  );

  it("steel, facade, roofing and lighting stay project-specific rather than inventing limits", () => {
    const steel = supplierRows("rebar");
    expect(steel).toHaveLength(4);
    expect(
      steel.find(row => row.id.endsWith(":product-spec"))!.expected
    ).toContain("project specification");
    expect(
      steel.find(row => row.id.endsWith(":recycled"))!.expected
    ).not.toMatch(/\d+\s*%/);
    const thermal = supplierRows("glazing").find(row =>
      row.id.endsWith(":thermal")
    )!;
    expect(thermal.expected).toContain("assembly U-factor");
    expect(thermal.expected).toContain("project specification");
    expect(thermal.expected).not.toMatch(/[≤<>]|\d+\s*W/);
    const solar = supplierRows("roof-membrane").find(row =>
      row.id.endsWith(":solar")
    )!;
    expect(solar.expected).toMatch(/initial or aged/);
    expect(solar.expected).not.toMatch(/\b(?:39|64|82)\b/);
    const interior = supplierRows("interior-lighting", v41);
    expect(interior).toHaveLength(4);
    expect(interior.map(row => row.expected).join(" ")).toMatch(/CCT/);
    expect(
      interior.find(row => row.id.endsWith(":photometry"))!.expected
    ).toMatch(/CRI.*TM-30/);
    expect(interior.map(row => row.expected).join(" ")).not.toMatch(
      /CRI\s*[≥>]|\b(?:80|90)\b/
    );
    const exterior = supplierRows("lighting");
    expect(
      exterior.find(row => row.id.endsWith(":photometry"))!.checkIds
    ).toEqual(["lighting:exterior-light-pollution"]);
    expect(exterior.flatMap(row => row.checkIds)).not.toContain(
      "lighting:interior-quality-and-controls"
    );
  });

  it("preserves entire registered project text, source and all chunk IDs without extracting unsafe numeric comparators", () => {
    const requirement = `  Compare reference 6 L/flush only in the aggregate calculation.\nDo not treat this number as a product maximum. ${"Keep the full project qualification and exception. ".repeat(65)}  `;
    const credits = [
      credit(1, "Environmental Product Declarations", requirement),
      credit(2, "Indoor Water Use Reduction", "Unrelated flow requirement"),
      credit(
        3,
        "Environmental Product Declarations",
        "Other certification text",
        { certificationId: 99 }
      ),
    ];
    const preview = materialScanPreview(
      "concrete",
      v4,
      credits,
      certificationId,
      "en"
    );
    const sheet = materialRequirementSheet(
      "concrete",
      v4,
      credits,
      certificationId,
      "en"
    );
    const registered = sheet.rows.filter(row => row.kind === "project");
    expect(registered).toHaveLength(1);
    expect(registered[0].expected).toBe(requirement);
    expect(registered[0].fullText).toBe(requirement);
    expect(registered[0].sourceUrl).toBe(credits[0].sourceEvidenceUrl);
    expect(registered[0].checkIds).toEqual(
      preview.registered.map(check => check.id)
    );
    expect(registered[0].checkIds.length).toBeGreaterThan(1);
    expect(registered[0]).not.toHaveProperty("operator");
    expect(registered[0]).not.toHaveProperty("limit");
    expect(sheet.hasProjectRequirements).toBe(true);
    expect(sheet.missing.noProjectRequirements).toBe(false);
    const serverChecks = buildLeedExpectedChecks(
      preview.suggestedCredits.filter(c =>
        preview.creditIds.includes(c.id)
      ) as any,
      preview.guides,
      "en"
    );
    expect(sheet.allChecks.map(check => check.id).sort()).toEqual(
      serverChecks.map(check => check.checkId).sort()
    );
  });

  it.each([
    ["paint-flat", v4, ["r1113-2011-flats"]],
    ["paint-nonflat", v4, ["r1113-2011-nonflat"]],
    ["primers", v4, ["r1113-2011-primers-sealers-undercoaters"]],
    ["floor-finish", v4, ["r1113-2011-floor-coatings"]],
    ["paint", v4, ["r1113-2011-industrial-maintenance"]],
    ["sealants", v4, ["r1168-2005-architectural-sealant"]],
    ["sealants", v41, ["r1168-2017-other-architectural-sealants-2019"]],
    ["adhesives", v41, ["r1168-2017-multipurpose-construction"]],
    ["paint-flat", v41, []],
    ["paint-nonflat", v41, []],
    ["primers", v41, []],
    ["facade-panels", v41, []],
    ["carpet", v4, []],
  ] as [string, string, string[]][])(
    "VOC %s / %s uses exact optional category/version profiles",
    (categoryId, version, expectedIds) => {
      const sheet = materialRequirementSheet(
        categoryId,
        version,
        [],
        certificationId,
        "en"
      );
      expect(sheet.referenceProfiles.map(profile => profile.id)).toEqual(
        expectedIds
      );
      const sourceProfiles = LEED_MATERIAL_GUIDES.find(
        guide => guide.id === "voc-profiles"
      )!.profiles!;
      for (const profile of sheet.referenceProfiles) {
        const source = sourceProfiles.find(item => item.id === profile.id)!;
        expect(source).toBeDefined();
        expect(profile.value).toBe(source.value);
        expect(profile.scope).toBe(source.scope.en);
        expect(profile.sourceUrl).toBe(source.sourceUrl);
        expect(profile.optional).toBe(true);
        expect(profile.binding).toBe(false);
        expect(sheet.allChecks.map(check => check.id)).not.toContain(
          profile.id
        );
        expect(sheet.rows.flatMap(row => row.checkIds)).not.toContain(
          profile.id
        );
      }
    }
  );

  it("VOC reference scope retains conditional classification, interior boundary and separate emissions", () => {
    const sheet = materialRequirementSheet(
      "sealants",
      v41,
      [],
      certificationId,
      "en"
    );
    expect(sheet.referenceProfiles[0].scope).toContain(
      "not a limit for every sealant"
    );
    expect(
      sheet.rows.find(row => row.id.endsWith(":identity"))!.expected
    ).toContain("waterproofing membrane");
    expect(
      sheet.rows.find(row => row.id.endsWith(":content"))!.expected
    ).toContain("excluding water and exempt compounds");
    expect(
      sheet.rows.find(row => row.id.endsWith(":emissions"))!.expected
    ).toContain("low g/L content does not replace");
    expect(sheet.rows.map(row => row.expected).join(" ")).not.toMatch(
      /50\s*g\/L|250\s*g\/L|775\s*g\/L/
    );
    const primerIds = materialRequirementSheet(
      "primers",
      v4,
      [],
      certificationId,
      "en"
    ).referenceProfiles.map(profile => profile.id);
    expect(primerIds).not.toContain("r1168-2005-porous-sealant-primer");
  });

  it.each(["handwash-faucet", "kitchen-faucet", "showers"])(
    "%s asks for flow at test pressure, never converts baseline into maximum",
    categoryId => {
      const sheet = materialRequirementSheet(
        categoryId,
        v41,
        [],
        certificationId,
        "en"
      );
      const flow = sheet.rows.find(row => row.id.endsWith(":flow"))!;
      expect(flow.expected).toContain("L/min at flowing test pressure");
      expect(flow.expected).toContain(
        "project specification, not the LEED baseline"
      );
      expect(flow.expected).toContain(
        "3-bar datasheet does not establish flow"
      );
      expect(flow.checkIds).toEqual(["water-fixtures:pressure-evidence"]);
      expect(sheet.rows.map(row => row.expected).join(" ")).not.toMatch(
        /1[.,]9|8[.,]3|9[.,]5|415|550/
      );
      expect(
        sheet.allChecks.find(
          check => check.id === "water-fixtures:baseline-rates-and-units"
        )!.detail
      ).toContain("calculation references");
    }
  );

  it.each(["wc", "urinals"])(
    "%s declares actual flush volume and compatible assembly, with no universal maximum",
    categoryId => {
      const rows = supplierRows(categoryId);
      const flush = rows.find(row => row.id.endsWith(":flush"))!;
      expect(flush.expected).toContain("L/flush");
      expect(flush.expected).toContain("compatible assembly");
      expect(flush.expected).toContain(
        "defined by the project, not the calculation baseline"
      );
      expect(flush.expected).not.toMatch(/\b6\b|3[.,]8|4[.,]8/);
      expect(rows.some(row => row.id.endsWith(":flow"))).toBe(false);
    }
  );

  it.each([v4, v41])(
    "EVSE uses only the resolver's exact version path: %s",
    version => {
      const credits = [
        credit(
          1,
          "Green Vehicles",
          "Install EVSE for the registered v4 option"
        ),
        credit(
          2,
          "Electric Vehicles",
          "Install EVSE for the registered v4.1 option"
        ),
        credit(3, "Indoor Water Use Reduction", "Flow rate requirement"),
        credit(4, "Environmental Product Declarations", "MR requirement"),
        credit(5, "Bicycle Facilities", "Cyclist shower requirement"),
        credit(6, "Electric Vehicles", "Foreign EVSE requirement", {
          certificationId: 99,
        }),
      ];
      const preview = materialScanPreview(
        "evse",
        version,
        credits,
        certificationId,
        "en"
      );
      const sheet = materialRequirementSheet(
        "evse",
        version,
        credits,
        certificationId,
        "en"
      );
      const expectedPath =
        version === v4
          ? "ev-mobility:v4-green-vehicles"
          : "ev-mobility:v41-installed-evse";
      expect(
        sheet.rows
          .filter(row => row.kind === "project")
          .flatMap(row => row.checkIds)
      ).toEqual(preview.registered.map(check => check.id));
      expect(
        sheet.rows.find(row => row.id.endsWith(":path"))!.checkIds
      ).toEqual([expectedPath]);
      expect(sheet.allChecks.map(check => check.id)).toEqual(
        [...preview.registered, ...preview.preparatory].map(check => check.id)
      );
      expect(
        sheet.allChecks.every(
          check =>
            check.id.startsWith("ev-mobility:") ||
            check.id.startsWith("credit:")
        )
      ).toBe(true);
      expect(
        sheet.allChecks.some(check =>
          /water|epd-carbon|bicycle|showers/.test(check.id)
        )
      ).toBe(false);
      expect(
        sheet.allChecks.some(check =>
          check.id.includes(version === v4 ? "v41-" : "v4-green")
        )
      ).toBe(false);
      expect(
        sheet.allChecks
          .filter(check => check.kind === "project")
          .map(check => check.creditId)
      ).toEqual([version === v4 ? 1 : 2]);
      expect(sheet.referenceProfiles).toEqual([]);
      if (version === v4)
        expect(
          sheet.rows.find(row => row.id.endsWith(":connectors"))!.expected
        ).not.toContain("ENERGY STAR");
      else
        expect(
          sheet.rows.find(row => row.id.endsWith(":connectors"))!.expected
        ).toContain("ENERGY STAR");
    }
  );

  it("v4.1 EV-ready retains only the ready option, not installed-EVSE or connector conditions", () => {
    const sheet = materialRequirementSheet(
      "ev-ready",
      v41,
      [
        credit(1, "Electric Vehicles Option 1", "Installed EVSE only"),
        credit(
          2,
          "Electric Vehicles Option 2",
          "Provide EV-ready dedicated circuits"
        ),
      ],
      certificationId,
      "en"
    );
    expect(
      sheet.rows
        .filter(row => row.kind === "project")
        .flatMap(row => row.checkIds)
    ).toEqual(["credit:2:1"]);
    expect(sheet.rows.find(row => row.id.endsWith(":path"))!.checkIds).toEqual([
      "ev-mobility:v41-ev-ready",
    ]);
    expect(sheet.rows.flatMap(row => row.checkIds)).not.toContain(
      "ev-mobility:v41-installed-evse"
    );
    expect(sheet.rows.some(row => row.id.endsWith(":connectors"))).toBe(false);
  });

  it("missing/ambiguous registered rules remain gaps, never supplied by library or another certification", () => {
    const absent = materialRequirementSheet(
      "concrete",
      v4,
      [credit(1, "Environmental Product Declarations", null)],
      certificationId,
      "pt"
    );
    expect(absent.missing.creditIds).toEqual([1]);
    expect(absent.missing.noProjectRequirements).toBe(true);
    expect(absent.rows.every(row => row.kind !== "project")).toBe(true);
    const ambiguous = materialRequirementSheet(
      "concrete",
      v4,
      [
        credit(
          1,
          "Environmental Product Declarations",
          "First conflicting text"
        ),
        credit(
          2,
          "Environmental Product Declarations",
          "Second conflicting text"
        ),
      ],
      certificationId,
      "en"
    );
    expect(ambiguous.missing.ambiguousCreditIds).toEqual([1, 2]);
    expect(ambiguous.hasProjectRequirements).toBe(false);
    expect(ambiguous.rows.every(row => row.kind !== "project")).toBe(true);
    const foreign = materialRequirementSheet(
      "concrete",
      v4,
      [
        credit(3, "Environmental Product Declarations", "Foreign rule", {
          certificationId: 99,
        }),
      ],
      certificationId,
      "en"
    );
    expect(foreign.hasProjectRequirements).toBe(false);
    for (const [categoryId, version] of [
      ["concrete", "LEED v5 BD+C: Data Centers"],
      ["concrete", "LEED v4 O+M"],
      ["unknown", v4],
    ]) {
      const sheet = materialRequirementSheet(
        categoryId,
        version,
        [],
        certificationId,
        "en"
      );
      expect(sheet.rows).toEqual([]);
      expect(sheet.allChecks).toEqual([]);
      expect(sheet.referenceProfiles).toEqual([]);
      expect(sheet.missing.noProjectRequirements).toBe(true);
      expect(
        sheet.missing.unknownCategory || sheet.missing.unsupportedVersion
      ).toBe(true);
    }
  });

  it.each(["pt", "en"] as const)(
    "every visible row references existing preview/server guide IDs, with localized documents in %s",
    language => {
      for (const version of [v4, v41])
        for (const category of LEED_MATERIAL_LIBRARY) {
          const preview = materialScanPreview(
            category.id,
            version,
            [],
            certificationId,
            language
          );
          const sheet = materialRequirementSheet(
            category.id,
            version,
            [],
            certificationId,
            language
          );
          const checks = buildLeedExpectedChecks(
            [] as any,
            preview.guides,
            language
          );
          expect(sheet.allChecks.map(check => check.id).sort()).toEqual(
            checks.map(check => check.checkId).sort()
          );
          for (const row of sheet.rows) {
            expect(row.checkIds.length).toBeGreaterThan(0);
            for (const id of row.checkIds)
              expect(preview.preparatory.some(check => check.id === id)).toBe(
                true
              );
            expect(
              preview.preparatory.find(check => check.id === row.checkIds[0])!
                .sourceUrl
            ).toBe(row.sourceUrl);
            expect(row.document).not.toContain(" / ");
            expect(
              row.parameter && row.expected && row.document && row.fullText
            ).toBeTruthy();
          }
          for (const check of sheet.allChecks)
            expect(check.documents.every(label => !label.includes(" / "))).toBe(
              true
            );
          expect(new Set(sheet.rows.map(row => row.id)).size).toBe(
            sheet.rows.length
          );
          expect(sheet).not.toHaveProperty("pass");
          expect(sheet).not.toHaveProperty("conform");
        }
    }
  );

  it("uncurated categories derive at most five first-sentence rows with the original check ID and retain the complete library", () => {
    const preview = materialScanPreview(
      "timber",
      v4,
      [],
      certificationId,
      "en"
    );
    const sheet = materialRequirementSheet(
      "timber",
      v4,
      [],
      certificationId,
      "en"
    );
    expect(sheet.rows.length).toBeLessThanOrEqual(5);
    expect(sheet.rows.map(row => row.id)).toEqual(
      preview.preparatory.slice(0, 5).map(check => check.id)
    );
    for (const row of sheet.rows) {
      const source = preview.preparatory.find(check => check.id === row.id)!;
      expect(source.detail.startsWith(row.expected)).toBe(true);
      expect(row.fullText).toBe(source.detail);
      expect(row.checkIds).toEqual([source.id]);
    }
    expect(sheet.allChecks.length).toBe(preview.preparatory.length);
    expect(sheet.allChecks.length).toBeGreaterThan(sheet.rows.length);
  });
});
