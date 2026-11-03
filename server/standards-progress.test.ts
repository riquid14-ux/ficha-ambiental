import { describe, expect, it } from "vitest";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { assessmentFor, readinessForStandard, relatedRequirements, requirementIsVerified, safeCsvCell, safeIds, validateAssessment } from "../shared/standards-progress";
import type { AssessmentInput, StandardAssessment, StandardEvidence } from "../shared/standards-types";
const standard = STANDARD_CATALOG[0];
const req = standard.requirements[0];
const now = Date.UTC(2026, 10, 3);
const evidence: StandardEvidence = { id: 1, projectId: 2, familyKey: req.familyKey, title: "Approved project scope", sourceUrl: "https://tenant.sharepoint.com/sites/environment/scope.pdf", sourceSystem: "SharePoint", version: "R1", owner: "Project manager", validUntil: null, createdBy: 10 };
const input: AssessmentInput = { projectId: 2, standardId: standard.id, requirementId: req.id, status: "verified", checkedEvidence: req.evidence.map((_, i) => i), evidenceIds: [1], notes: "Scope, boundaries and approvals reviewed against reference R1.", gap: null, responsible: "Project manager", dueAt: null, justification: null };
function row(overrides: Partial<StandardAssessment> = {}): StandardAssessment { return { projectId: 2, standardId: standard.id, requirementId: req.id, status: "verified", checkedEvidenceJson: JSON.stringify(input.checkedEvidence), evidenceIdsJson: "[1]", notes: input.notes, gap: null, responsible: "Project manager", dueAt: null, justification: null, reviewedBy: 10, reviewedAt: now - 1000, ...overrides }; }
describe("Standards preparation", () => {
  it("contains the 15 distinct standards/families requested and substantive bilingual guides", () => {
    expect(STANDARD_CATALOG).toHaveLength(15);
    expect(new Set(STANDARD_CATALOG.map(s => s.id)).size).toBe(15);
    for (const s of STANDARD_CATALOG) {
      expect(s.requirements.length).toBeGreaterThanOrEqual(10);
      expect(s.sources.length).toBeGreaterThan(0);
      expect(s.scopeNote.pt.length).toBeGreaterThan(40);
      expect(new Set(s.requirements.map(r => r.id)).size).toBe(s.requirements.length);
      for (const r of s.requirements) { expect(r.guideline.pt.length).toBeGreaterThan(30); expect(r.guideline.en.length).toBeGreaterThan(30); expect(r.evidence.length).toBeGreaterThanOrEqual(2); }
    }
  });
  it("distinguishes ISO guidance, technical and GHG verification from system certification", () => {
    expect(STANDARD_CATALOG.find(s => s.id === "iso-31000")?.kind).toBe("guidance");
    expect(STANDARD_CATALOG.find(s => s.id === "iso-14060")?.kind).toBe("guidance");
    expect(STANDARD_CATALOG.find(s => s.id === "iso-22237")?.kind).toBe("technical");
    expect(STANDARD_CATALOG.find(s => s.id === "iso-14064")?.kind).toBe("verification");
  });
  it("starts unassessed projects at 0 with explicit evidence gaps", () => {
    const result = readinessForStandard(standard, [], [], 2, now);
    expect(result.percent).toBe(0); expect(result.open).toBe(standard.requirements.length); expect(result.missingEvidence).toBe(result.total);
  });
  it("requires every evidence item and a source before verification", () => {
    expect(validateAssessment(req, { ...input, checkedEvidence: [0] }, [evidence], now)).toBeTruthy();
    expect(validateAssessment(req, { ...input, evidenceIds: [] }, [evidence], now)).toBeTruthy();
    expect(validateAssessment(req, input, [evidence], now)).toBeNull();
  });
  it("requires a substantive reviewer conclusion", () => {
    expect(validateAssessment(req, { ...input, notes: "yes" }, [evidence], now)).toBeTruthy();
  });
  it("does not accept forged or stale evidence from another project", () => {
    expect(validateAssessment(req, input, [{ ...evidence, projectId: 3 }], now)).toBeTruthy();
    expect(requirementIsVerified(req, row(), [{ ...evidence, projectId: 3 }], now)).toBe(false);
    expect(requirementIsVerified(req, row(), [{ ...evidence, validUntil: now }], now)).toBe(false);
    expect(requirementIsVerified(req, row(), [{ ...evidence, sourceUrl: "javascript:alert(1)" }], now)).toBe(false);
  });
  it("rejects repeated and out-of-range checklist evidence indexes", () => {
    expect(validateAssessment(req, { ...input, checkedEvidence: [0, 0, 1] }, [evidence], now)).toBeTruthy();
    expect(validateAssessment(req, { ...input, checkedEvidence: [99] }, [evidence], now)).toBeTruthy();
  });
  it("a status alone is never proof of a completed review", () => {
    expect(requirementIsVerified(req, row({ reviewedBy: null }), [evidence], now)).toBe(false);
    expect(requirementIsVerified(req, row({ reviewedAt: null }), [evidence], now)).toBe(false);
    expect(requirementIsVerified(req, row(), [evidence], now)).toBe(true);
  });
  it("only excludes justified non-applicability, never turns all N/A into 100%", () => {
    const nA = standard.requirements.map(r => row({ requirementId: r.id, status: "not_applicable", justification: "Outside the assessed organizational scope with documented rationale." }));
    expect(readinessForStandard(standard, nA, [], 2, now)).toMatchObject({ applicable: 0, excluded: standard.requirements.length, percent: 0 });
    expect(readinessForStandard(standard, [row({ status: "not_applicable", justification: "n/a" })], [], 2, now).excluded).toBe(0);
  });
  it("never rounds incomplete readiness to 100%", () => {
    const lots = { ...standard, requirements: Array.from({ length: 201 }, (_, i) => ({ ...req, id: `req-${i}` })) };
    const rows = lots.requirements.slice(1).map(r => row({ requirementId: r.id }));
    expect(readinessForStandard(lots, rows, [evidence], 2, now).percent).toBe(99);
  });
  it("readiness is scoped per project and per standard, with no auto pass from shared sources", () => {
    const assessments = [row()];
    expect(assessmentFor(assessments, 3, standard.id, req.id)).toBeUndefined();
    expect(readinessForStandard(standard, assessments, [evidence], 3, now).verified).toBe(0);
    expect(readinessForStandard(STANDARD_CATALOG[1], assessments, [evidence], 2, now).verified).toBe(0);
  });
  it("suggests common documents across standards without mutating assessments", () => {
    const related = relatedRequirements(STANDARD_CATALOG, "risk");
    expect(new Set(related.map(r => r.standardId)).size).toBeGreaterThan(3);
    expect(readinessForStandard(standard, [], [evidence], 2, now).verified).toBe(0);
  });
  it("flags overdue unclosed work but not completed reviews", () => {
    expect(readinessForStandard(standard, [row({ status: "in_progress", dueAt: now - 1 })], [evidence], 2, now).overdue).toBe(1);
    expect(readinessForStandard(standard, [row({ dueAt: now - 1 })], [evidence], 2, now).overdue).toBe(0);
  });
  it("handles malformed persisted indexes and neutralizes spreadsheet formulas", () => {
    expect(safeIds("invalid")).toEqual([]); expect(safeIds('[1,1,"2",-1,3]')).toEqual([1,3]);
    expect(safeCsvCell("=HYPERLINK(\"evil\")")).toContain("'=HYPERLINK");
    expect(safeCsvCell(" report")).toBe('" report"');
  });
  it("counts corporate ISO once and does not aggregate legacy building scores", () => {
    const corporateEvidence = { ...evidence, projectId: null, scopeKey: "corporate" };
    const corporateRow = row({ projectId: null, scopeKey: "corporate" });
    const legacyRows = [2, 3, 4, 5, 6, 7].map(projectId => row({ projectId, scopeKey: `project-${projectId}` }));
    const result = readinessForStandard(standard, [corporateRow, ...legacyRows], [corporateEvidence, evidence], null, now);
    expect(result.total).toBe(standard.requirements.length);
    expect(result.verified).toBe(1);
    expect(assessmentFor(legacyRows, null, standard.id, req.id)).toBeUndefined();
  });
  it("does not approve corporate ISO using legacy project evidence", () => {
    const corporateInput = { ...input, projectId: null };
    expect(validateAssessment(req, corporateInput, [evidence], now)).toBeTruthy();
    const wrongScope = { ...evidence, projectId: null, scopeKey: "project-2" };
    expect(validateAssessment(req, corporateInput, [wrongScope], now)).toBeTruthy();
    expect(requirementIsVerified(req, row({ projectId: null, scopeKey: "project-2" }), [wrongScope], now)).toBe(false);
  });
  it("shares a single corporate document without auto-approving another ISO", () => {
    const corporateEvidence = { ...evidence, projectId: null, scopeKey: "corporate" };
    const corporateRow = row({ projectId: null, scopeKey: "corporate" });
    expect(requirementIsVerified(req, corporateRow, [corporateEvidence], now)).toBe(true);
    expect(readinessForStandard(STANDARD_CATALOG[1], [corporateRow], [corporateEvidence], null, now).verified).toBe(0);
  });
});
