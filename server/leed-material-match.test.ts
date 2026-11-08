import { beforeEach, describe, expect, it, vi } from "vitest";
import { compareAsBuiltValue, isMaterialAnalysisCurrent, materialAnalysisContext, numericValueHasCitation, type AsBuiltRequirement } from "../shared/leed-as-built";
import { BUILDING_PIECES } from "../shared/leed-building-model";
import { materialTemplatesForArea } from "../shared/leed-material-library";
import { attachConfirmedElementRequirements, confirmedMaterialRequirements, confirmedRequirementsForElement, leedElementAreaSchema, leedRequirementSuggestions, readLeedElementRequirementCatalog, type ConfirmedElementRequirement } from "../shared/leed-element-requirements";
import type { LeedCredit, LeedMaterial } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({ llm: vi.fn(), config: vi.fn(), certification: vi.fn(), credits: vi.fn(), save: vi.fn(), document: vi.fn(), material: vi.fn() }));
vi.mock("./ai-gateway", () => ({ callApprovedAi: mocks.llm, getApprovedAiConfig: mocks.config }));
vi.mock("./db", () => ({ getDb: vi.fn(), getLeedCredits: mocks.credits, getLeedMaterialDocumentById: mocks.document, getLeedMaterialById: mocks.material }));
vi.mock("./leed-element-requirements-data", async original => ({ ...await original<typeof import("./leed-element-requirements-data")>(), readLeedElementRequirementCertification: mocks.certification, saveLeedElementRequirement: mocks.save }));
import { TRPCError } from "@trpc/server";
import { analyseLeedMaterialPdf, buildLeedExpectedChecks, buildLeedInsufficientDocumentAnalysis, buildLeedManualDocumentAnalysis, manualLeedMaterialAnalysisInputSchema, validateLeedDocumentAnalysis } from "./leed-material-analysis";
import { applyLeedElementRequirementChange } from "./leed-element-requirements-data";
import { createLeedElementRequirementsRouter } from "./leed-element-requirements-router";

const version = "LEED v4 BD+C: Data Centers";
const requirement: AsBuiltRequirement = { id: "voc-paint-flat", requirement: "Teor de COV da tinta mate", source: "CARB 2007 SCM / LEED EQ", revision: "2007 SCM", operator: "max", value: 50, unit: "g/L" };
const credit = { id: 7, certificationId: 3, creditType: "credit", requirements: "Generic scorecard text is not a confirmed threshold", updatedAt: new Date(), title: "Low-emitting", itemCode: "EQ" } as LeedCredit;
const confirmation: ConfirmedElementRequirement = { ...requirement, area: "salas_servidores", elementId: "paint-flat", projectId: 4, certificationId: 3, version, creditId: 7, creditOption: "Option 1 — VOC content", confirmed: true, confirmedBy: 11, confirmedByName: "Human reviewer", confirmedAt: 1700000000000 };
const certification = { id: 3, projectId: 4, leedSystem: version, elementRequirementsJson: JSON.stringify({ schemaVersion: 1, revision: 1, requirements: [confirmation] }) };
function material(cert = certification) { return { id: 2, certificationId: 3, buildingArea: "salas_servidores", elementName: "Interior flat paints", productName: "Paint X", manufacturer: "Maker X", recordStatus: "proposed", creditIdsJson: "[7]", metadataJson: JSON.stringify(attachConfirmedElementRequirements({ identityConfirmed: true }, "salas_servidores", "paint-flat", cert, [credit])) } as LeedMaterial; }
function pdf(text: string, page = 1) { return { pageCount: page, pages: [{ page, text }], text }; }
function evaluate(r: AsBuiltRequirement, value: number | null, unit: string | null, quotes: string[], status = "supports") {
  const expected = [{ checkId: "asbuilt:test", creditId: null, requirement: r.requirement, detail: r.requirement, kind: "as_built_requirement" as const, source: r.source, revision: r.revision, ...(r.operator === "documentary" ? { confirmedDocumentary: true } : { limit: r }) }];
  const raw = buildLeedInsufficientDocumentAnalysis(expected, version, "manual_cited");
  Object.assign(raw.checks[0], { status, extractedValue: value, extractedUnit: unit, citations: quotes.map(quote => ({ page: 1, quote })) });
  return validateLeedDocumentAnalysis(raw, expected, pdf(quotes.join("\n")), version).checks[0];
}
beforeEach(() => { vi.clearAllMocks(); mocks.config.mockReturnValue({ provider: "azure_openai" }); mocks.certification.mockResolvedValue(certification); mocks.credits.mockResolvedValue([credit]); });

describe("LEED material match — real server comparator", () => {
  it("documentary cited evidence supports; absent evidence is insufficient", () => {
    const r = { ...requirement, operator: "documentary" as const, value: null, unit: "" };
    expect(evaluate(r, null, null, ["Environmental Product Declaration EN 15804"]).status).toBe("supports");
    expect(evaluate(r, null, null, []).status).toBe("insufficient");
  });
  it.each([[38, "supports"], [70, "does_not_support"]])("max50 with cited %s g/L -> %s", (value, status) => { expect(evaluate(requirement, Number(value), "g/L", [`VOC ${value} g/L`]).status).toBe(status); });
  it("number without same literal numeric+unit citation cannot support", () => {
    expect(evaluate(requirement, 38, "g/L", ["low VOC"], "supports").status).toBe("insufficient");
    expect(evaluate(requirement, 38, "g/L", ["38", "g/L"]).status).toBe("insufficient");
  });
  it("does not convert units", () => { expect(evaluate(requirement, 0.32, "lb/gal", ["0.32 lb/gal"]).status).toBe("insufficient"); });
  it.each(["38 g/l", "38 g / L", "38.0 g/L", "38,00 g/l"])("normalizes citation spelling %s only", quote => { expect(evaluate(requirement, 38, "g/L", [quote]).status).toBe("supports"); });
  it.each([[85, "supports"], [78, "does_not_support"]])("supports SRI label preceding %s", (value, status) => { expect(evaluate({ ...requirement, operator: "min", value: 82, unit: "SRI" }, Number(value), "SRI", [`SRI ${value}`]).status).toBe(status); });
  it.each([[0, "supports"], [5, "does_not_support"]])("equal0 cited %s -> %s", (value, status) => { expect(evaluate({ ...requirement, operator: "equal", value: 0 }, Number(value), "g/L", [`${value} g/L`]).status).toBe(status); });
  it.each(["supports", "does_not_support", "insufficient", "not_applicable"])("AI status %s never controls arithmetic", status => { expect(evaluate(requirement, 38, "g/L", ["38 g/l"], status).status).toBe("supports"); expect(evaluate(requirement, 70, "g/L", ["70 g/L"], status).status).toBe("does_not_support"); });
  it.each(["138 g/L", "0.38 g/L", "-38 g/L", "38 g/Litre", "38 g/L/kg", "abc38 g/L"])("does not match numeric/unit substrings %s", quote => { expect(numericValueHasCitation(38, "g/L", [{ quote }])).toBe(false); });
  it("does not fold SI prefix case or accept infinite thresholds", () => { expect(compareAsBuiltValue({ ...requirement, unit: "MPa" }, 38, "mPa")).toBe("insufficient"); expect(compareAsBuiltValue({ ...requirement, value: Infinity }, 38, "g/L")).toBe("insufficient"); });
});

describe("confirmed catalogue, exact certification and seed gating", () => {
  it("imports refined Zod4 schema and keeps seed suggestions inactive", () => {
    const cert = { ...certification, elementRequirementsJson: null };
    expect(confirmedRequirementsForElement(cert, "salas_servidores", "paint-flat", [credit])).toEqual([]);
    const suggestions = leedRequirementSuggestions("salas_servidores", "paint-flat");
    expect(suggestions[0]).toMatchObject({ id: requirement.id, confirmed: false, mustConfirm: true, value: 50 });
    expect(buildLeedExpectedChecks([credit], [], "pt", material(cert), cert)).toEqual([]);
  });
  it("water baseline and non-LEED GWP are suggestions, not active automatic thresholds", () => {
    expect(leedRequirementSuggestions("agua", "wc")[0]).toMatchObject({ value: 6, mustConfirm: true });
    expect(leedRequirementSuggestions("arrefecimento", "chiller")[0].note.en).toContain("NOT the LEED credit");
    expect(confirmedRequirementsForElement({ ...certification, elementRequirementsJson: null }, "agua", "wc", [credit])).toEqual([]);
  });
  it.each([{ version: "LEED v4.1 BD+C" }, { certificationId: 99 }, { projectId: 99 }, { elementId: "paint-nonflat" }, { creditId: 99 }])("excludes wrong scope/version %j", patch => {
    const cert = { ...certification, elementRequirementsJson: JSON.stringify({ schemaVersion: 1, revision: 1, requirements: [{ ...confirmation, ...patch }] }) };
    expect(confirmedRequirementsForElement(cert, "salas_servidores", "paint-flat", [credit])).toEqual([]);
  });
  it("requires credit option and valid operator/value/unit, audits human confirmation context", () => {
    const { confirmedBy: _a, confirmedByName: _b, confirmedAt: _c, ...r } = confirmation;
    const input = { projectId: 4, certificationId: 3, version, expectedRevision: 0, area: "salas_servidores" as const, elementId: "paint-flat", requirementId: r.id, requirement: r };
    const change = applyLeedElementRequirementChange(readLeedElementRequirementCatalog(null), certification, input, { id: 19, name: "Actual human" }, [credit]);
    expect(change.before).toBeNull(); expect(change.after).toMatchObject({ confirmedBy: 19, confirmedByName: "Actual human", creditOption: r.creditOption, source: r.source, revision: r.revision });
    expect(change.catalog.revision).toBe(1);
    expect(() => applyLeedElementRequirementChange(readLeedElementRequirementCatalog(null), certification, { ...input, requirement: { ...r, creditOption: "" } }, { id: 19, name: null }, [credit])).toThrow();
    expect(() => applyLeedElementRequirementChange(readLeedElementRequirementCatalog(null), certification, { ...input, requirement: { ...r, value: null } }, { id: 19, name: null }, [credit])).toThrow();
  });
  it("update and removal have old/new context and monotonic revision, stale saves conflict", () => {
    const { confirmedBy: _a, confirmedByName: _b, confirmedAt: _c, ...r } = confirmation;
    const input = { projectId: 4, certificationId: 3, version, expectedRevision: 1, area: "salas_servidores" as const, elementId: "paint-flat", requirementId: r.id, requirement: { ...r, value: 40, revision: "R2" } };
    const current = readLeedElementRequirementCatalog(certification.elementRequirementsJson);
    const change = applyLeedElementRequirementChange(current, certification, input, { id: 19, name: null }, [credit]);
    expect(change.before?.value).toBe(50); expect(change.after?.value).toBe(40); expect(change.catalog.revision).toBe(2);
    const removal = applyLeedElementRequirementChange(change.catalog, certification, { ...input, requirement: undefined, expectedRevision: 2 }, { id: 19, name: null }, [credit]);
    expect(removal.before?.revision).toBe("R2"); expect(removal.after).toBeNull(); expect(removal.catalog.requirements).toEqual([]);
    expect(() => applyLeedElementRequirementChange(change.catalog, certification, input, { id: 19, name: null }, [credit])).toThrowError(expect.objectContaining({ code: "CONFLICT" }));
  });
  it("copy is reusable across two products but source/revision/option tampering fails", () => {
    const m = material(); expect(confirmedMaterialRequirements(m, certification, [credit])).toEqual([confirmation]);
    expect(confirmedMaterialRequirements({ ...m, id: 8, productName: "Other real product" }, certification, [credit])).toEqual([confirmation]);
    const metadata = JSON.parse(m.metadataJson!); metadata.asBuiltRequirements[0].value = 5;
    expect(() => confirmedMaterialRequirements({ ...m, metadataJson: JSON.stringify(metadata) }, certification, [credit])).toThrow();
  });
  it("catalog-backed checks only use confirmed requirements, not generic scorecard text", () => { const checks = buildLeedExpectedChecks([credit], [], "pt", material(), certification); expect(checks).toHaveLength(1); expect(checks[0]).toMatchObject({ checkId: "asbuilt:voc-paint-flat", creditId: 7, limit: requirement, creditOption: confirmation.creditOption }); });
  it("unconfirmed client-supplied procurement thresholds never become active", () => { const m = { ...material(), metadataJson: JSON.stringify({ procurementCategoryId: "paint-flat", asBuiltRequirements: [requirement] }) }; expect(buildLeedExpectedChecks([], [], "pt", m, certification)).toEqual([]); });
  it("rejects unknown element and corrupted persistence instead of using seed fallback", () => { expect(() => leedRequirementSuggestions("agua", "paint-flat")).toThrow(); expect(() => readLeedElementRequirementCatalog("broken")).toThrow(); });
  it("all 10 model areas and cascading server-room elements are valid", () => { for (const piece of BUILDING_PIECES) expect(leedElementAreaSchema.safeParse(piece.area).success).toBe(true); expect(materialTemplatesForArea("salas_servidores").map(e => e.id)).toEqual(expect.arrayContaining(["paint-flat", "adhesives", "carpet"])); });
});

describe("current analysis, real pages and explicit no-AI/manual path", () => {
  it("product, manufacturer, PDF bound material version, source and ANY catalogue revision invalidate scans", () => {
    const m = material(); const a = { version, context: materialAnalysisContext(m, version, [credit], certification) };
    expect(isMaterialAnalysisCurrent(a, m, version, [credit], certification)).toBe(true);
    expect(isMaterialAnalysisCurrent(a, { ...m, productName: "Changed" }, version, [credit], certification)).toBe(false);
    expect(isMaterialAnalysisCurrent(a, { ...m, manufacturer: "Changed" }, version, [credit], certification)).toBe(false);
    const changed = { ...certification, elementRequirementsJson: JSON.stringify({ schemaVersion: 1, revision: 2, requirements: [confirmation] }) };
    expect(isMaterialAnalysisCurrent(a, m, version, [credit], changed)).toBe(false);
    expect(isMaterialAnalysisCurrent(a, m, "LEED v5", [credit], certification)).toBe(false);
    expect(isMaterialAnalysisCurrent(a, m, version, [credit])).toBe(false);
  });
  it("manual extraction requires actual page+quote and runs server arithmetic; human review always", () => {
    const m = material(); const expected = buildLeedExpectedChecks([credit], [], "pt", m, certification);
    const input = manualLeedMaterialAnalysisInputSchema.parse({ documentId: 8, version, context: materialAnalysisContext(m, version, [credit], certification), extractions: [{ checkId: expected[0].checkId, extractedValue: 70, extractedUnit: "g/L", citations: [{ page: 1, quote: "70 g/l" }] }] });
    const result = buildLeedManualDocumentAnalysis(input, expected, pdf("Maker X Paint X VOC 70 g/l"), m, [credit], certification);
    expect(result).toMatchObject({ analysisMode: "manual_cited", humanReviewRequired: true }); expect(result.checks[0].status).toBe("does_not_support"); expect(result.findings[0].sourceReference).toBe("p. 1: 70 g/l");
    expect(() => buildLeedManualDocumentAnalysis({ ...input, extractions: [{ ...input.extractions[0], citations: [{ page: 2, quote: "70 g/l" }] }] }, expected, pdf("Maker X Paint X VOC 70 g/l"), m, [credit], certification)).toThrow("Unverifiable page quotation");
    expect(() => buildLeedManualDocumentAnalysis(input, expected, pdf("Maker X Paint X VOC 38 g/l"), m, [credit], certification)).toThrow("Unverifiable page quotation");
  });
  it("manual stale/cross-version context conflicts and extractions max20", () => {
    const m = material(); const expected = buildLeedExpectedChecks([credit], [], "pt", m, certification);
    const input = { documentId: 8, language: "pt" as const, version: "LEED v4.1", context: materialAnalysisContext(m, version, [credit], certification), extractions: [] };
    expect(() => buildLeedManualDocumentAnalysis(input, expected, pdf("text"), m, [credit], certification)).toThrowError(expect.objectContaining({ code: "CONFLICT" }));
    expect(manualLeedMaterialAnalysisInputSchema.safeParse({ ...input, extractions: Array.from({ length: 21 }, (_, i) => ({ checkId: `${i}`, extractedValue: null, extractedUnit: null, citations: [] })) }).success).toBe(false);
  });
  it("disabled gateway is explicit insufficient, does not call AI or fallback", async () => {
    mocks.config.mockImplementation(() => { throw new TRPCError({ code: "PRECONDITION_FAILED" }); });
    const result = await analyseLeedMaterialPdf(material(), [credit], version, pdf("Paint X VOC 38 g/L"), "pt", { actor: { id: 11 }, documentId: 8 }, certification);
    expect(result).toMatchObject({ analysisMode: "manual_required", humanReviewRequired: true, evidenceAssessment: "insufficient_or_ambiguous" }); expect(result.checks.every(c => c.status === "insufficient" && !c.citations.length)).toBe(true); expect(mocks.llm).not.toHaveBeenCalled();
  });
  it("active provider error is not silently turned into no-AI success", async () => { mocks.llm.mockRejectedValue(new TRPCError({ code: "BAD_GATEWAY" })); await expect(analyseLeedMaterialPdf(material(), [credit], version, pdf("Paint X VOC 38 g/L"), "pt", { actor: { id: 11 }, documentId: 8 }, certification)).rejects.toMatchObject({ code: "BAD_GATEWAY" }); });
});

describe("protected requirementsForElement project/company RBAC adapter", () => {
  function ctx(role = "pm") { return { user: { id: 11, role, name: "Human", totpEnabled: 1, createdAt: new Date() }, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext; }
  const scope = { projectId: 4, certificationId: 3, area: "salas_servidores" as const, elementId: "paint-flat" };
  it("only confirmed endpoint returns active rules while workspace separately supplies suggestions", async () => {
    const access = vi.fn(async () => undefined); const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: access, getUserDisplayName: () => "Human" }).createCaller(ctx());
    expect(await caller.requirementsForElement(scope)).toEqual([confirmation]);
    const ws = await caller.elementRequirementsWorkspace(scope); expect(ws.confirmed).toEqual([confirmation]); expect(ws.suggestions[0].confirmed).toBe(false); expect(access).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }), 4);
  });
  it.each(["ee", "eep", "observador", "raa"])("denies role %s before catalogue IO", async role => { const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: vi.fn(), getUserDisplayName: () => "Human" }).createCaller(ctx(role)); await expect(caller.requirementsForElement(scope)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(mocks.certification).not.toHaveBeenCalled(); });
  it("enforces project/company/module adapter before any certification lookup", async () => { const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: async () => { throw new TRPCError({ code: "FORBIDDEN" }); }, getUserDisplayName: () => "Human" }).createCaller(ctx()); await expect(caller.requirementsForElement(scope)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(mocks.certification).not.toHaveBeenCalled(); });
  it("manual endpoint denies storage key from another material before private PDF IO", async () => {
    mocks.document.mockResolvedValue({ id: 8, materialId: 2, mimeType: "application/pdf", fileKey: "leed/materials/4/999/other.pdf" });
    mocks.material.mockResolvedValue(material());
    const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: async () => undefined, getUserDisplayName: () => "Human" }).createCaller(ctx());
    await expect(caller.manualMaterialDocumentAnalysis({ documentId: 8, version, context: materialAnalysisContext(material(), version, [credit], certification), extractions: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("manual endpoint denies another project/company grant before private PDF IO", async () => {
    mocks.document.mockResolvedValue({ id: 8, materialId: 2, mimeType: "application/pdf", fileKey: "leed/materials/4/2/source.pdf" });
    mocks.material.mockResolvedValue(material());
    const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: async () => { throw new TRPCError({ code: "FORBIDDEN" }); }, getUserDisplayName: () => "Human" }).createCaller(ctx());
    await expect(caller.manualMaterialDocumentAnalysis({ documentId: 8, version, context: materialAnalysisContext(material(), version, [credit], certification), extractions: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("cannot mix certification of another project even if both projects accessible", async () => { const caller = createLeedElementRequirementsRouter({ assertProjectFeatureAccess: async () => undefined, getUserDisplayName: () => "Human" }).createCaller(ctx()); await expect(caller.requirementsForElement({ ...scope, projectId: 99 })).rejects.toMatchObject({ code: "NOT_FOUND" }); });
});
