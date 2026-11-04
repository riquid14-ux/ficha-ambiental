import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildLeedStrategySummary, strategyCategoryForCredit, knownAvailablePoints, type LeedStrategyCredit } from "../shared/leed-strategy";
import { parseLeedScorecardCsv } from "./routers";

const certification = { targetLevel: "gold", leedSystem: "LEED v4 BD+C: Data Centers", sourceFilename: "source.csv" };
const credit = (patch: Partial<LeedStrategyCredit> = {}): LeedStrategyCredit => ({ id: 1, sourceRow: 10, category: "Energy and Atmosphere", creditType: "credit", title: "Optimize Energy Performance", availablePoints: 18, availablePointsLabel: "18 points", baseScenarioPoints: "0", goldScenarioPoints: "4", platinumScenarioPoints: "8", selectedForTarget: true, ...patch });

describe("decision maxima are not scenario sums", () => {
  it("uses strategy / theme maximum, not share of scenario", () => {
    const summary = buildLeedStrategySummary(certification, [credit()]);
    const category = summary.categories[0];
    expect(category.maximumPoints).toBe(18);
    expect(category.officialMaximumPoints).toBe(33);
    expect(category.progressPercent).toBeCloseTo(4 / 33 * 100);
    expect(category.progressPercent).not.toBe(100);
    expect(summary.decisionMaximumPoints).toBe(110);
  });
  it("keeps an unknown source maximum null with a known subtotal, not zero", () => {
    const summary = buildLeedStrategySummary({ targetLevel: "gold" }, [credit(), credit({ id: 2, title: "Independent credit", availablePointsLabel: "TBC 6 points", availablePoints: 6, selectedForTarget: false })]);
    expect(summary.maximumPoints).toBeNull();
    expect(summary.knownMaximumPoints).toBe(18);
    expect(summary.unknownMaximumCount).toBe(1);
    expect(summary.categories[0].progressPercent).toBeNull();
    expect(summary.categories[0].unknownExploreCount).toBe(1);
  });
  it("never converts the importer's empty maximum projection to a known zero", () => {
    expect(knownAvailablePoints(credit({ availablePoints: 0, availablePointsLabel: "" }))).toBeNull();
    expect(knownAvailablePoints(credit({ availablePoints: 99, availablePointsLabel: "0 points" }))).toBe(0);
  });
  it("excludes project information even when it carries numeric points and is selected", () => {
    const summary = buildLeedStrategySummary(certification, [credit(), credit({ id: 2, category: "Project Information", creditType: "project_information", goldScenarioPoints: "100", availablePointsLabel: "100" }), credit({ id: 3, category: "Sustainable Sites", creditType: "prerequisite", goldScenarioPoints: "100", availablePointsLabel: "100" })]);
    expect(summary.currentPoints).toBe(4);
    expect(summary.maximumPoints).toBe(18);
    expect(summary.categories.map(category => category.category)).not.toContain("Project Information");
    expect(summary.projectInformationRows).toHaveLength(1);
    expect(summary.prerequisiteCount).toBe(1);
  });
  it("aggregates repeated credit / option titles once, without duplicate current, verified or maximum", () => {
    const summary = buildLeedStrategySummary(certification, [credit({ title: "Optimize Energy Performance — Option 1", technicalStatus: "conform", sourceEvidenceUrl: "https://example.org/one" }), credit({ id: 2, title: "Optimize Energy Performance — Option 2", goldScenarioPoints: "8", technicalStatus: "conform", sourceEvidenceUrl: "https://example.org/two" })]);
    expect(summary.maximumPoints).toBe(18);
    expect(summary.currentPoints).toBe(8);
    expect(summary.verifiedSelectedPoints).toBe(8);
    expect(summary.selectedHeadroomPoints).toBe(10);
    expect(summary.alternativeCount).toBe(1);
  });
  it("does not use shared item codes to collapse unrelated credits or prerequisites", () => {
    const summary = buildLeedStrategySummary(certification, [credit({ itemCode: "EA.1.1" }), credit({ id: 2, itemCode: "EA.1.1", title: "Enhanced Commissioning", availablePointsLabel: "6 points", goldScenarioPoints: "6" })]);
    expect(summary.currentPoints).toBe(10);
    expect(summary.maximumPoints).toBe(24);
  });
  it("LEED ND location is an alternative to the LT category, not an extra 16 points", () => {
    const summary = buildLeedStrategySummary(certification, [credit({ category: "Location and Transportation", title: "LEED for Neighborhood Development Location", availablePointsLabel: "16 points", goldScenarioPoints: "16" }), credit({ id: 2, category: "Location and Transportation", title: "Access to Quality Transit", availablePointsLabel: "5 points", goldScenarioPoints: "5" })]);
    const category = summary.categories[0];
    expect(category.maximumPoints).toBe(16);
    expect(category.currentPoints).toBe(16);
    expect(category.explorePoints).toBe(0);
    expect(category.alternativeCount).toBe(1);
    expect(category.unknownExploreCount).toBe(1);
  });
  it("source maximum and initial baseline do not move when the target and selections change", () => {
    const rows = [credit()]; const before = JSON.stringify(rows);
    const gold = buildLeedStrategySummary(certification, rows);
    const platinum = buildLeedStrategySummary({ ...certification, targetLevel: "platinum" }, rows.map(row => ({ ...row, selectedForTarget: false })));
    expect(platinum.maximumPoints).toBe(gold.maximumPoints);
    expect(platinum.initial).toEqual(gold.initial);
    expect(gold.currentPoints).toBe(4);
    expect(platinum.currentPoints).toBe(0);
    expect(JSON.stringify(rows)).toBe(before);
  });
  it("repairs only imported exact MR titles in Data Centers display grouping, not stored categories", () => {
    const row = credit({ title: "Environmental Product Declarations" });
    expect(strategyCategoryForCredit(row, certification.leedSystem)).toBe("Materials and Resources");
    expect(row.category).toBe("Energy and Atmosphere");
    expect(strategyCategoryForCredit({ ...row, sourceRow: null }, certification.leedSystem)).toBe("Energy and Atmosphere");
    expect(strategyCategoryForCredit(row, "LEED v5 BD+C")).toBe("Energy and Atmosphere");
  });
});

const sourcePath = "/home/ubuntu/upload/WIP_StartCampusSIN02_LEEDUpdatedScorecard_25.08(LEEDDataCenter28.07(1).csv";
describe.runIf(existsSync(sourcePath))("provided project CSV regression", () => {
  it("gives source maxima 110, fixed initial 17 / 51 / 82, not category scenario denominators", () => {
    const parsed = parseLeedScorecardCsv(readFileSync(sourcePath, "utf8"));
    const imported = { ...certification, leedSystem: parsed.leedSystem, targetLevel: "platinum", sourceSummaryJson: JSON.stringify(parsed.summary) };
    const summary = buildLeedStrategySummary(imported, parsed.credits);
    expect(summary.maximumPoints).toBe(110);
    expect(summary.currentPoints).toBe(82);
    expect(summary.verifiedSelectedPoints).toBe(0);
    expect(summary.initial.base.points).toBe(17);
    expect(summary.initial.gold.points).toBe(51);
    expect(summary.initial.gold.unknownCount).toBe(15);
    expect(summary.initial.platinum.points).toBe(82);
    const expected = [["Integrative Process", 1, 1], ["Location and Transportation", 16, 7], ["Sustainable Sites", 10, 8], ["Water Efficiency", 11, 11], ["Energy and Atmosphere", 33, 19], ["Materials and Resources", 13, 11], ["Indoor Environmental Quality", 16, 15], ["Innovation", 6, 6], ["Regional Priority", 4, 4]];
    for (const [name, maximum, current] of expected) {
      const category = summary.categories.find(category => category.category === name)!;
      expect(category.maximumPoints).toBe(maximum);
      expect(category.currentPoints).toBe(current);
      expect(category.officialMaximumPoints).toBe(maximum);
      expect(category.progressPercent).toBeCloseTo(Number(current) / Number(maximum) * 100);
    }
    expect(summary.categories.find(category => category.category === "Materials and Resources")?.categoryReviewCount).toBe(6);
    expect(summary.projectInformationRows).toHaveLength(5);
    expect(summary.prerequisiteCount).toBe(11);
    expect(summary.theoreticalExtrasPoints).toBe(4);
    expect(summary.selectedHeadroomPoints).toBe(24);
    expect(summary.explorePoints).toBe(28);
    expect(summary).not.toHaveProperty("guaranteedTotal");
  });
});
