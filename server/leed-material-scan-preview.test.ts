import { describe, expect, it } from "vitest";
import { materialScanPreview } from "../shared/leed-material-scan-preview";
import { buildLeedExpectedChecks } from "./leed-material-analysis";
import { materialVisual } from "../shared/leed-material-visuals";
const version = "LEED v4 BD+C: Data Centers";
const credits = [
  {
    id: 1,
    certificationId: 2,
    title: "Environmental Product Declarations",
    itemCode: "MRc2",
    requirements: "Exact product EPD with current verification",
    sourceEvidenceUrl: "https://www.usgbc.org/credits/example",
  },
];
describe("material scan preview mirrors current server checks", () => {
  it.each(["pt", "en"] as const)(
    "uses the same IDs and requirements in %s",
    language => {
      const p = materialScanPreview("concrete", version, credits, 2, language);
      const checks = buildLeedExpectedChecks(
        credits as any,
        p.guides,
        language
      );
      expect(
        [...p.registered.map(r => r.id), ...p.preparatory.map(r => r.id)].sort()
      ).toEqual(checks.map(c => c.checkId).sort());
      expect(p.registered[0].requirement).toBe(credits[0].requirements);
      expect(p.preparatory.every(c => c.detail && c.documents.length)).toBe(
        true
      );
    }
  );
  it("never turns library guidance or absent requirements into project criteria", () => {
    const p = materialScanPreview(
      "concrete",
      version,
      [{ ...credits[0], requirements: null }],
      2,
      "pt"
    );
    expect(p.registered).toEqual([]);
    expect(p.preparatory.length).toBeGreaterThan(0);
  });
  it("EVSE excludes unrelated water and lighting project requirements", () => {
    const p = materialScanPreview(
      "evse",
      "LEED v4.1 BD+C: Data Centers",
      [
        ...credits,
        {
          id: 2,
          certificationId: 2,
          title: "Indoor Water Use Reduction",
          requirements: "Flow limit",
        },
        {
          id: 3,
          certificationId: 2,
          title: "Electric Vehicles",
          requirements: "Applicable EVSE requirement",
        },
      ],
      2,
      "en"
    );
    expect(p.registered.map(c => c.creditId)).toEqual([3]);
  });
  it("illustrations are scoped library images, never installed product data", () => {
    expect(materialVisual("concrete")?.src).toContain(
      "branding%2Fleed-library"
    );
    expect(materialVisual("concrete")?.label.pt).toContain("não do produto");
    expect(materialVisual("evse")).toBeNull();
  });
});
