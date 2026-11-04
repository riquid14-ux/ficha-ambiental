import { describe, expect, it } from "vitest";
import { leedOfficialMaximumReference } from "../shared/leed-strategy";

/**
 * Verified 2026-11-04 against USGBC's Data Centers worksheet (cached values
 * and SUM formulas, excluding the alternative LEED ND location path):
 * v4: https://www.usgbc.org/resources/checklist-leed-v4-building-design-and-construction
 * file: https://build.usgbc.org/l/413862/2019-01-16/ndzk5h/413862/152746/LEED_v4_for_Building_Design_and_Construction__1_PAGE.xlsx
 * v4.1: https://www.usgbc.org/resources/leed-v41-bdc-scorecard
 * file: https://build.usgbc.org/bdc41scorecard
 * Both: IP 1, LT 16, SS 10, WE 11, EA 33, MR 13, EQ 16, IN 6, RP 4 = 110.
 * LEED ND is mutually exclusive with other LT credits, not an extra 16:
 * https://www.usgbc.org/sites/default/files/LEED%20v4%20BDC_07.25.19_current.pdf (p.11)
 * The project CSV declares v4 with v4.1 substitutions. A reference maximum
 * is NOT confirmation of the project's registered pathway or eligibility.
 */
describe("official Data Centers maximum reference", () => {
  it.each(["LEED v4 BD+C: Data Centers", "LEED v4.1 BD+C: Data Centers"])("uses the confirmed adaptation only: %s", system => {
    const reference = leedOfficialMaximumReference(system);
    expect(reference?.totalPoints).toBe(110);
    expect(Object.values(reference!.categoryPoints).reduce((sum, n) => sum + n, 0)).toBe(110);
    expect(reference?.categoryPoints["Energy and Atmosphere"]).toBe(33);
    expect(reference?.categoryPoints["Location and Transportation"]).toBe(16);
    expect(reference?.sourceUrl).toMatch(/^https:\/\/www\.usgbc\.org\//);
  });
  it("does not apply Data Centers maxima to an unknown version or another adaptation", () => {
    for (const system of [null, "LEED v5 BD+C", "LEED v4.1 BD+C: Core and Shell", "LEED v4 BD+C", "unknown"])
      expect(leedOfficialMaximumReference(system)).toBeNull();
  });
});
