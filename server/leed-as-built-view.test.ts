import { describe, expect, it } from "vitest";
import { asBuiltRequirementSchema, compareAsBuiltValue, isMaterialAnalysisCurrent, materialAnalysisContext, numericValueHasCitation } from "../shared/leed-as-built";
import { currentReviewDocuments, installationTraceabilityComplete, materialReviewSummary } from "../client/src/components/leed/leed-as-built-view";
const requirement = asBuiltRequirementSchema.parse({ id: "voc", requirement: "VOC content", source: "Approved specification section 4", revision: "R2", operator: "max", value: 50, unit: "g/L" });
const material = { id: 12, certificationId: 2, productName: "Exact P1", manufacturer: "Maker", recordStatus: "installed", creditIdsJson: "[]", metadataJson: JSON.stringify({ identityConfirmed: true, installationDate: "2026-11-01", location: "Room A", installationReference: "ACC 1", installationResponsible: "Reviewer", asBuiltRequirements: [requirement] }) };
const analysis = { version: "v4.1", context: materialAnalysisContext(material, "v4.1", []), checks: [{ checkId: "asbuilt:voc", creditId: null, requirement: requirement.requirement, status: "supports", extractedValue: 20, extractedUnit: "g/L", rationale: "Literal value found", citations: [{ page: 1, quote: "VOC 20 g/L" }], gaps: [] }] };
const document = { id: 33, materialId: 12, analysisStatus: "completed", analysisJson: JSON.stringify(analysis) };
describe("conservative as-built comparison", () => {
  it("uses only explicit compatible units, never converts", () => {
    expect(compareAsBuiltValue(requirement, 20, "g/L")).toBe("supports");
    expect(compareAsBuiltValue(requirement, 60, "g/L")).toBe("does_not_support");
    expect(compareAsBuiltValue(requirement, 20, "mg/m3")).toBe("insufficient");
    expect(compareAsBuiltValue(requirement, null, "g/L")).toBe("insufficient");
    expect(compareAsBuiltValue({ ...requirement, unit: "MPa", operator: "min", value: 30 }, 35, "mPa")).toBe("insufficient");
  });
  it("requires the exact cited numeric value and its unit together", () => {
    expect(numericValueHasCitation(20, "g/L", [{ quote: "VOC content: 20 g/L." }])).toBe(true);
    expect(numericValueHasCitation(20, "g/L", [{ quote: "VOC content: 120 g/L." }])).toBe(false);
    expect(numericValueHasCitation(20, "g/L", [{ quote: "VOC content: 20 mg/m3." }])).toBe(false);
    expect(numericValueHasCitation(20.5, "g/L", [{ quote: "VOC: 20,5 g/L" }])).toBe(true);
  });
  it("validates numeric requirements and source/version without inventing limits", () => {
    expect(asBuiltRequirementSchema.safeParse({ ...requirement, source: "" }).success).toBe(false);
    expect(asBuiltRequirementSchema.safeParse({ ...requirement, unit: "" }).success).toBe(false);
    expect(asBuiltRequirementSchema.safeParse({ ...requirement, value: null }).success).toBe(false);
    expect(asBuiltRequirementSchema.safeParse({ ...requirement, operator: "documentary", value: null }).success).toBe(true);
  });
});
describe("current evidence and installation traceability", () => {
  it("does not accept a library proposal or an incomplete installed record as installation evidence", () => {
    expect(installationTraceabilityComplete({ ...material, productName: "", manufacturer: "" })).toBe(false);
    expect(installationTraceabilityComplete({ ...material, metadataJson: JSON.stringify({ identityConfirmed: true }) })).toBe(false);
    expect(installationTraceabilityComplete(material)).toBe(true);
  });
  it("invalidates product, LEED version, metadata and actual requirement changes", () => {
    expect(isMaterialAnalysisCurrent(analysis, material, "v4.1", [])).toBe(true);
    expect(isMaterialAnalysisCurrent(analysis, { ...material, productName: "P2" }, "v4.1", [])).toBe(false);
    expect(isMaterialAnalysisCurrent(analysis, material, "v5", [])).toBe(false);
    expect(isMaterialAnalysisCurrent(analysis, { ...material, metadataJson: null }, "v4.1", [])).toBe(false);
    const creditMaterial = { ...material, creditIdsJson: "[1]" };
    const a = { ...analysis, context: materialAnalysisContext(creditMaterial, "v4.1", [{ id: 1, requirements: "Original" }]) };
    expect(isMaterialAnalysisCurrent(a, creditMaterial, "v4.1", [{ id: 1, requirements: "Changed" }])).toBe(false);
  });
  it("rejects legacy, failed, queued, another material and partial checklists for a conformity decision", () => {
    expect(currentReviewDocuments(material, [document], "v4.1", [])).toHaveLength(1);
    for (const patch of [{ materialId: 99 }, { analysisStatus: "failed" }, { analysisStatus: "queued" }, { analysisJson: JSON.stringify({ ...analysis, context: undefined }) }, { analysisJson: JSON.stringify({ ...analysis, checks: [] }) }]) expect(currentReviewDocuments(material, [{ ...document, ...patch }], "v4.1", [])).toEqual([]);
  });
  it("counts requirements once, retains conflicts and gives no stale green status", () => {
    expect(materialReviewSummary(material, [document, { ...document, id: 34 }], "v4.1", [])).toMatchObject({ supports: 1, total: 1, stage: "readyDecision" });
    const conflict = { ...document, id: 34, analysisJson: JSON.stringify({ ...analysis, checks: [{ ...analysis.checks[0], status: "does_not_support", extractedValue: 60, extractedUnit: "g/L", citations: [{ page: 1, quote: "VOC 60 g/L" }] }] }) };
    expect(materialReviewSummary(material, [document, conflict], "v4.1", [])).toMatchObject({ conflicts: 1, supports: 0, stage: "conflict" });
    expect(materialReviewSummary({ ...material, productName: "Changed" }, [document], "v4.1", [])).toMatchObject({ supports: 0, stage: "stale" });
  });
});
