import { describe, expect, it } from "vitest";
import { resolveLeedProcurement, type ProcurementCredit } from "../shared/leed-material-procurement";
import { procurementReviewScope } from "../client/src/components/leed/leed-material-analysis-view";
const v4 = "LEED v4 BD+C: Data Centers";
const v41 = "LEED v4.1 BD+C: Data Centers";
const row = (id: number, title: string, extra: Partial<ProcurementCredit> = {}): ProcurementCredit => ({ id, certificationId: 2, title, requirements: `Registered requirement ${id}`, ...extra });
const scorecard = [
  row(1, "Green Vehicles", { requirements: "Install EVSE at eligible parking spaces" }),
  row(2, "Electric Vehicles", { requirements: "Install EVSE at eligible parking spaces" }),
  row(3, "Bicycle Facilities"), row(4, "Indoor Water Use Reduction"), row(5, "Outdoor Water Use Reduction"),
  row(6, "Interior Lighting"), row(7, "Light Pollution Reduction"), row(8, "Heat Island Reduction"),
  row(9, "Environmental Product Declarations"), row(10, "Sourcing of Raw Materials"), row(11, "Material Ingredients"),
  row(12, "Building Life-Cycle Impact Reduction"), row(13, "Low-Emitting Materials"),
];
describe("explicit LEED procurement applicability", () => {
  it.each([[v4, 1], [v41, 2]] as const)("EVSE has only version-specific charger requirements for %s, never water/lighting/MR/bicycles", (version, id) => {
    const plan = resolveLeedProcurement("evse", version, scorecard, 2);
    expect(plan.creditIds).toEqual([id]);
    expect(plan.suggestedCredits.map(credit => credit.id)).toEqual([id]);
    expect(plan.guides.map(guide => guide.id)).toEqual(["ev-mobility"]);
    const checkIds = plan.guides.flatMap(guide => guide.checks.map(check => check.id));
    expect(checkIds.some(key => /bicycle|showers|ev-ready/.test(key))).toBe(false);
    expect(checkIds).toContain(`ev-mobility:${version === v4 ? "v4-green-vehicles" : "v41-installed-evse"}`);
    expect(plan.contextualCredits).toEqual([]);
    expect(plan.contextualGuides.map(guide => guide.id)).toEqual(["epd-carbon"]);
    expect(plan.contextualGuides.flatMap(guide => guide.checks).some(check => /lighting/.test(check.id))).toBe(false);
  });
  it("concrete has no water, lighting, heat-island, bicycles, EV or generic indoor-emissions requirement", () => {
    const plan = resolveLeedProcurement("concrete", v41, scorecard, 2);
    expect(plan.creditIds).toEqual([9, 10, 11]);
    expect(plan.contextualCredits.map(credit => credit.id)).toEqual([12]);
    expect(plan.creditIds).not.toContain(12); // Whole-building LCA remains context.
  });
  it("uses category not broad area to separate indoor/outdoor water and lighting", () => {
    expect(resolveLeedProcurement("handwash-faucet", v41, scorecard, 2).creditIds).toEqual([4]);
    expect(resolveLeedProcurement("irrigation", v41, scorecard, 2).creditIds).toEqual([5]);
    expect(resolveLeedProcurement("interior-lighting", v41, scorecard, 2).creditIds).toEqual([6]);
    expect(resolveLeedProcurement("lighting", v41, scorecard, 2).creditIds).toEqual([7]);
    expect(resolveLeedProcurement("fire-detection", v41, scorecard, 2).creditIds).toEqual([]);
    expect(resolveLeedProcurement("unknown", v41, scorecard, 2).creditIds).toEqual([]);
  });
  it("does not merge options/aliases with different requirements or duplicate equivalent aliases", () => {
    const identical = [row(21, "Electric Vehicles", { requirements: "Install EVSE" }), row(22, "Veículos elétricos", { requirements: "Install EVSE" })];
    expect(resolveLeedProcurement("evse", v41, identical, 2).creditIds).toEqual([21]);
    expect(resolveLeedProcurement("evse", v41, identical, 2).duplicates.map(credit => credit.id)).toEqual([22]);
    const conflicting = [...identical, row(23, "Electric Vehicles", { requirements: "Different registered edition or option" })];
    const plan = resolveLeedProcurement("evse", v41, conflicting, 2);
    expect(plan.creditIds).toEqual([]); expect(plan.ambiguousCredits).toHaveLength(3);
  });
  it("keeps prerequisite and credit distinct, preferring nonempty aliases without inventing requirements", () => {
    const rows = [row(31, "Indoor Water Use Reduction", { creditType: "prerequisite" }), row(32, "Indoor Water Use Reduction", { creditType: "credit" }), row(33, "Indoor Water Use Reduction", { creditType: "credit", requirements: null })];
    expect(resolveLeedProcurement("wc", v41, rows, 2).creditIds).toEqual([31, 32]);
    const missing = resolveLeedProcurement("evse", v41, [row(34, "Electric Vehicles", { requirements: " " })], 2);
    expect(missing.creditIds).toEqual([]); expect(missing.missingRequirements).toEqual([34]);
  });
  it("fails closed for unknown certification, declared nonmatching or malformed scope and unsupported version", () => {
    const rows = [row(41, "Electric Vehicles", { certificationId: 8 }), row(42, "Electric Vehicles", { certificationId: undefined }), row(43, "Electric Vehicles", { buildingAreasJson: '["agua"]' }), row(44, "Electric Vehicles", { buildingAreasJson: "broken" })];
    expect(resolveLeedProcurement("evse", v41, rows, 2).creditIds).toEqual([]);
    for (const version of ["LEED v4.1", "LEED v5 BD+C", "LEED v4.1 ID+C", "LEED v4 O+M", ""]) {
      const plan = resolveLeedProcurement("evse", version, scorecard, 2);
      expect(plan.supportedVersion).toBe(false); expect(plan.creditIds).toEqual([]); expect(plan.guides).toEqual([]);
    }
  });
  it("does not equate readiness or alternative fuels with installed EVSE", () => {
    expect(resolveLeedProcurement("ev-ready", v4, scorecard, 2).creditIds).toEqual([]);
    const readiness = row(51, "Electric Vehicles · Option 2", { requirements: "Provide EV-ready infrastructure" });
    expect(resolveLeedProcurement("evse", v41, [readiness], 2).creditIds).toEqual([]);
    expect(resolveLeedProcurement("ev-ready", v41, [readiness], 2).creditIds).toEqual([51]);
    expect(resolveLeedProcurement("evse", v4, [row(52, "Green Vehicles", { requirements: "Provide alternative fuel facilities" })], 2).creditIds).toEqual([]);
    expect(resolveLeedProcurement("ev-ready", v41, scorecard, 2).creditIds).toEqual([]);
    expect(resolveLeedProcurement("evse", v41, [row(53, "Electric Vehicles", { requirements: "Option 2: EV-ready charging infrastructure" })], 2).creditIds).toEqual([]);
  });
  it("preserves but isolates wrong-category legacy credit links and snapshot evidence", () => {
    const material = { certificationId: 2, creditIdsJson: "[2,4,6,9]", metadataJson: '{"procurementCategoryId":"evse"}', requirementsSnapshot: JSON.stringify(scorecard.map(credit => ({ ...credit, creditId: credit.id }))) };
    expect(procurementReviewScope(material, v41, scorecard)).toMatchObject({ linkedIds: [2], excludedIds: [4,6,9] });
    expect(procurementReviewScope(material, v41)).toMatchObject({ linkedIds: [2], excludedIds: [4,6,9] });
    expect(material.creditIdsJson).toBe("[2,4,6,9]");
  });
});
