import { beforeEach, describe, expect, it, vi } from "vitest";
const gateway = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("./ai-gateway", () => ({ callApprovedAi: gateway.call, getApprovedAiConfig: () => ({ provider: "azure_openai", deployment: "test-deployment" }) }));
import { analyseLeedMaterialPdf, assertLeedMaterialUploadContext, buildLeedExpectedChecks, buildLeedMaterialUpdate, buildLeedProcurementCreate, validateLeedDocumentAnalysis } from "./leed-material-analysis";
import { leedUsedMaterialComplete, leedUsedQuantitiesSchema, resolveLeedProcurement } from "../shared/leed-material-procurement";
import { createLeedMaterialInputSchema, leedMaterialMetadataSchema } from "../shared/leed-material-record";
import { isMaterialAnalysisCurrent, materialAnalysisContext } from "../shared/leed-as-built";
import type { LeedCredit, LeedMaterial } from "../drizzle/schema";
const version = "LEED v4.1 BD+C: Data Centers";
const credits = [
  { id: 3, certificationId: 2, itemCode: "MRc2", title: "Environmental Product Declarations", requirements: "Supply the matching verified EPD", updatedAt: new Date("2026-11-01") },
  { id: 4, certificationId: 2, title: "Sourcing of Raw Materials", requirements: "Supply sourcing declaration" },
  { id: 5, certificationId: 2, title: "Low-Emitting Materials", requirements: null },
  { id: 6, certificationId: 7, title: "Environmental Product Declarations", requirements: "Other certification" },
  { id: 8, certificationId: 2, title: "Indoor Air Quality Assessment", requirements: "No category match" },
] as LeedCredit[];
const material = { id: 1, certificationId: 2, buildingArea: "estrutura", elementName: "Betão estrutural por classe", productName: null, manufacturer: null, recordStatus: "to_verify", metadataJson: JSON.stringify({ procurementCategoryId: "concrete", identityConfirmed: false }), creditIdsJson: "[3,4,5]", technicalStatus: "evidence_pending" } as LeedMaterial;
const pdf = { text: "Maker Alpha Mix C35 Rev 2", pageCount: 1, pages: [{ page: 1, text: "Maker Alpha Mix C35 Rev 2" }] };
const literal = (value: string | null) => ({ value, citations: value ? [{ page: 1, quote: "Maker Alpha Mix C35 Rev 2" }] : [] });
function raw(checks = buildLeedExpectedChecks([], [], "en")) {
  return { documentSummary: "Supplier technical sheet", findings: [], evidenceAssessment: "insufficient_or_ambiguous", confidence: 70, gaps: [], missingData: [], version, humanReviewRequired: false, checks: checks.map(c => ({ checkId: c.checkId, creditId: c.creditId, requirement: c.requirement, status: "insufficient", rationale: "Document does not include the declaration", citations: [], gaps: [], extractedValue: null, extractedUnit: null })), epdSnapshot: { epdNumber: null, productName: null, productGrade: null, manufacturer: null, validUntil: null, declaredUnit: null, gwpA1A3: null, module: null, gwpIndicator: null, reference: null, source: null, verificationNote: null, serviceLifeYears: null, citations: [] }, materialExtraction: { productName: literal("Mix C35"), manufacturer: literal("Maker Alpha"), productGrade: literal("C35"), reference: literal(null), documentRevision: literal("Rev 2") } };
}
beforeEach(() => vi.clearAllMocks());
describe("category-only procurement library", () => {
  it("automatically suggests only current certification requirements and routes concrete guides", () => {
    const plan = resolveLeedProcurement("concrete", version, credits, 2);
    expect(plan.creditIds).toEqual([3, 4]); expect(plan.missingRequirements).toEqual([]);
    expect(plan.guides.map(g => g.id)).toEqual(["epd-carbon", "concrete"]);
    expect(plan.category).not.toHaveProperty("recordStatus");
  });
  it.each(["LEED v5 BD+C", "BREEAM", "LEED v4 O+M", "", "LEED v4.1 ID+C"])("does not import thresholds for unsupported system %s", unsupported => {
    const plan = resolveLeedProcurement("concrete", unsupported, credits, 2);
    expect(plan.supportedVersion).toBe(false); expect(plan.creditIds).toEqual([]); expect(plan.guides).toEqual([]);
  });
  it("server create helper reroutes links instead of trusting client suggestions", () => {
    const input = createLeedMaterialInputSchema.parse({ certificationId: 2, buildingArea: "agua", elementName: "Concrete category", creditIds: [8], metadata: { procurementCategoryId: "concrete" } });
    expect(buildLeedProcurementCreate(input, version, credits)).toMatchObject({ buildingArea: "estrutura", creditIds: [3,4], recordStatus: "to_verify" });
    expect(() => buildLeedProcurementCreate(input, "LEED v5", credits)).toThrow("Library");
  });
  it("allows missing identity only with a valid pending procurement category", () => {
    expect(() => assertLeedMaterialUploadContext(material, version)).not.toThrow();
    expect(() => assertLeedMaterialUploadContext({ ...material, metadataJson: null }, version)).toThrow("procurement category");
    expect(() => assertLeedMaterialUploadContext({ ...material, recordStatus: "installed" }, version)).toThrow("pending dossier");
    expect(() => assertLeedMaterialUploadContext({ ...material, recordStatus: "proposed" }, version)).toThrow("pending dossier");
    expect(() => assertLeedMaterialUploadContext(material, "LEED v5")).toThrow();
    expect(() => assertLeedMaterialUploadContext({ ...material, productName: "Product Alpha", manufacturer: "Maker Alpha", metadataJson: null }, version)).not.toThrow();
  });
});
describe("literal extraction with human confirmation", () => {
  it("extracts identity from a plain datasheet without claiming an EPD or approval", () => {
    const result = validateLeedDocumentAnalysis(raw(), [], pdf, version);
    expect(result.materialExtraction?.productName.value).toBe("Mix C35");
    expect(result.epdSnapshot.productName).toBeNull(); expect(result.humanReviewRequired).toBe(true);
    expect(result.evidenceAssessment).toBe("insufficient_or_ambiguous");
  });
  it("rejects invented extraction, quote and page", () => {
    const fabricated = raw(); fabricated.materialExtraction.productName.value = "Mix C50";
    expect(() => validateLeedDocumentAnalysis(fabricated, [], pdf, version)).toThrow("literal");
    const page = raw(); page.materialExtraction.manufacturer.citations[0].page = 2;
    expect(() => validateLeedDocumentAnalysis(page, [], pdf, version)).toThrow("quotation");
  });
  it("mock gateway receives only current literal requirements; no fallback/storage URL or automatic writes", async () => {
    const plan = resolveLeedProcurement("concrete", version, credits, 2);
    const expected = buildLeedExpectedChecks(credits.slice(0,3), plan.guides, "en", material);
    gateway.call.mockResolvedValue({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(raw(expected)) } }] });
    const result = await analyseLeedMaterialPdf(material, credits.slice(0,3), version, pdf, "en", { actor: { id: 9 }, documentId: 11 });
    expect(result.materialExtraction?.manufacturer.value).toBe("Maker Alpha");
    const request = gateway.call.mock.calls[0][0];
    expect(request.purpose).toBe("leed_material_document"); expect(request.messages[0].content).toContain("ONLY a library category");
    expect(JSON.stringify(request)).not.toContain("file_url"); expect(JSON.stringify(request)).not.toContain("Other certification");
    expect(request.response_format.json_schema.schema.required).toContain("materialExtraction"); expect(gateway.call).toHaveBeenCalledOnce();
  });
  it("preserves v2 context and invalidates confirmed identity/quantity changes", () => {
    const analysis = { version, context: materialAnalysisContext(material, version, credits) };
    expect(isMaterialAnalysisCurrent(analysis, material, version, credits)).toBe(true);
    const patch = buildLeedMaterialUpdate(material, { materialId: 1, productName: "Mix C35", manufacturer: "Maker Alpha", metadata: { procurementCategoryId: "concrete", identityConfirmed: true } }, credits);
    expect(patch.technicalStatus).toBe("evidence_pending"); expect(patch.assessorConclusion).toBeNull();
    expect(isMaterialAnalysisCurrent(analysis, { ...material, ...patch }, version, credits)).toBe(false);
  });
});
describe("used-material confirmation", () => {
  const metadata = { identityConfirmed: true, usedConfirmed: true, usedQuantities: { weight: 2.5, weightUnit: "t", areaM2: 22 }, location: "Level 1 slab", installationReference: "ASB-12", installationResponsible: "Site reviewer", installationDate: "2026-11-01" };
  it("supports kg/t and/or area without conversion, preserving both and invalidating technical decision", () => {
    expect(leedMaterialMetadataSchema.parse(metadata).usedQuantities).toEqual({ weight: 2.5, weightUnit: "t", areaM2: 22 });
    expect(leedUsedMaterialComplete({ productName: "Mix C35", manufacturer: "Maker", metadata })).toBe(true);
    expect(buildLeedMaterialUpdate({ ...material, productName: "Mix C35", manufacturer: "Maker" }, { materialId: 1, recordStatus: "installed", quantity: 2.5, quantityUnit: "t", metadata: metadata as any }, credits)).toMatchObject({ quantity: "2.5", quantityUnit: "t", technicalStatus: "evidence_pending" });
  });
  it.each([{}, { weight: 0, weightUnit: "kg" }, { weight: 4 }, { areaM2: -2 }, { weight: 1, weightUnit: "m3" }, { weight: Infinity, weightUnit: "kg" }])("rejects invalid usage quantities %j", value => expect(leedUsedQuantitiesSchema.safeParse(value).success).toBe(false));
  it("blocks installed status without actual site confirmation and never treats a category as product identity", () => {
    expect(() => buildLeedMaterialUpdate(material, { materialId: 1, recordStatus: "installed" }, credits)).toThrow("Usage requires");
    expect(leedUsedMaterialComplete({ ...material, metadata })).toBe(false);
    expect(leedUsedMaterialComplete({ productName: "P", manufacturer: "M", metadata: { ...metadata, usedConfirmed: false } })).toBe(false);
  });
  it("rejects generic identity, invalid dates and updates removing confirmation on confirmed installed records", () => {
    expect(leedUsedMaterialComplete({ productName: "unknown", manufacturer: "Maker", metadata })).toBe(false);
    expect(leedUsedMaterialComplete({ productName: "P", manufacturer: "M", metadata: { ...metadata, installationDate: "2026-02-30" } })).toBe(false);
    const used = { ...material, recordStatus: "installed", productName: "P", manufacturer: "M", metadataJson: JSON.stringify(metadata) } as LeedMaterial;
    expect(() => buildLeedMaterialUpdate(used, { materialId: 1, metadata: { ...metadata, usedConfirmed: false } as any }, credits)).toThrow("Usage requires");
  });
});
