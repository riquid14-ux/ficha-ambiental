import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLeedMaterialInputSchema, leedMaterialMetadataSchema, updateLeedMaterialInputSchema } from "../shared/leed-material-record";
import type { LeedCredit, LeedMaterial } from "../drizzle/schema";
const mocks = vi.hoisted(() => ({ info: vi.fn(), text: vi.fn(), destroy: vi.fn(), llm: vi.fn() }));
vi.mock("pdf-parse", () => ({ PDFParse: class { getInfo = mocks.info; getText = mocks.text; destroy = mocks.destroy; } }));
vi.mock("./ai-gateway", () => ({ callApprovedAi: mocks.llm, getApprovedAiConfig: () => ({ provider: "azure_openai", deployment: "test-deployment" }) }));
import { analyseLeedMaterialPdf, buildLeedExpectedChecks, buildLeedMaterialUpdate, extractLeedPdf, LEED_PDF_LIMITS, validateLeedDocumentAnalysis, withLeedAnalysisGuard, type LeedExpectedCheck } from "./leed-material-analysis";
import { getMaterialGuides } from "../shared/leed-material-guides";
const material = { id: 1, certificationId: 2, productName: "Product Alpha", elementName: "Steel", buildingArea: "estrutura", materialFamily: "steel", metadataJson: null, quantity: "0", quantityUnit: "kg", creditIdsJson: "[3]", technicalStatus: "conform", assessorConclusion: "Approved by human assessor", assessorConfidence: null } as LeedMaterial;
const credit = { id: 3, certificationId: 2, title: "EPD", requirements: "Provide valid EPD", deliverables: "EPD", updatedAt: new Date() } as LeedCredit;
const pdf = { text: "Product Alpha EPD valid until 2020-01-01 GWP 0 kgCO2e per kg A1-A3", pages: [{ page: 1, text: "Product Alpha EPD valid until 2020-01-01 GWP 0 kgCO2e per kg A1-A3" }], pageCount: 1 };
const expected: LeedExpectedCheck[] = [{ checkId: "credit:3:1", creditId: 3, requirement: "Provide valid EPD", detail: "EPD", kind: "registered_requirement" }];
function result() {
  return { documentSummary: "A product declaration", findings: [], evidenceAssessment: "supports_part_of_requirement", confidence: 80, gaps: [], humanReviewRequired: false, version: "LEED v4.1 BD+C", missingData: [], checks: [{ checkId: "credit:3:1", creditId: 3, requirement: "Provide valid EPD", status: "supports", rationale: "EPD explicitly provided", citations: [{ page: 1, quote: "Product Alpha EPD" }], gaps: [] }], epdSnapshot: { epdNumber: null, productName: null, productGrade: null, manufacturer: null, validUntil: null, declaredUnit: null, gwpA1A3: null, module: null, gwpIndicator: null, reference: null, source: null, verificationNote: null, serviceLifeYears: null, citations: [] } };
}
beforeEach(() => { vi.clearAllMocks(); mocks.destroy.mockResolvedValue(undefined); });
describe("LEED material metadata", () => {
  it("keeps zero GWP/quantity and declared units without conversion", () => {
    expect(leedMaterialMetadataSchema.parse({ gwpA1A3: 0, declaredUnit: "1 m3", module: "A1-A3" })).toEqual({ gwpA1A3: 0, declaredUnit: "1 m3", module: "A1-A3" });
    const value = createLeedMaterialInputSchema.parse({ certificationId: 2, buildingArea: "estrutura", elementName: "Concrete", quantity: 0 });
    expect(value.quantity).toBe(0); expect(value.recordStatus).toBe("to_verify");
    expect(buildLeedMaterialUpdate(material, { materialId: 1, quantity: 0, quantityUnit: "m3" }, [credit])).toMatchObject({ quantity: "0", quantityUnit: "m3", technicalStatus: "evidence_pending", assessorConclusion: null });
  });
  it.each([{ gwpA1A3: Infinity, declaredUnit: "kg" }, { gwpA1A3: 0 }, { serviceLifeYears: 0 }, { installationDate: "2026-02-30" }, { epdSourceUrl: "http://example.com" }, { verificationNote: "a".repeat(4001) }, { unexpected: "value" }])("rejects invalid bounded metadata %j", value => {
    expect(leedMaterialMetadataSchema.safeParse(value).success).toBe(false);
  });
  it("accepts negative biogenic GWP and bounded VOC fields without inference", () => {
    expect(leedMaterialMetadataSchema.parse({ gwpA1A3: -20, gwpIndicator: "GWP-total", declaredUnit: "1 kg", vocContentGL: 0, vocCategory: "paint", vocStandard: "ISO 11890", emissionsTestReference: "Test 123" })).toMatchObject({ gwpA1A3: -20, vocContentGL: 0 });
    expect(leedMaterialMetadataSchema.safeParse({ vocContentGL: -1 }).success).toBe(false);
    expect(leedMaterialMetadataSchema.safeParse({ vocContentGL: Infinity }).success).toBe(false);
  });
  it("rejects unknown update fields, duplicate credit IDs and empty changes", () => {
    expect(updateLeedMaterialInputSchema.safeParse({ materialId: 1, technicalStatus: "conform" }).success).toBe(false);
    expect(updateLeedMaterialInputSchema.safeParse({ materialId: 1, creditIds: [2, 2] }).success).toBe(false);
    expect(updateLeedMaterialInputSchema.safeParse({ materialId: 1 }).success).toBe(false);
  });
  it("leaves a human decision unchanged on a semantically unchanged quantity", () => {
    expect(buildLeedMaterialUpdate(material, { materialId: 1, quantity: 0 }, [credit])).toEqual({ quantity: "0" });
  });
});
describe("strict LEED document analysis", () => {
  it("forces human review and rebuilds actual page references", () => {
    const parsed = validateLeedDocumentAnalysis(result(), expected, pdf, "LEED v4.1 BD+C");
    expect(parsed.humanReviewRequired).toBe(true); expect(parsed.findings[0].sourceReference).toBe("p. 1: Product Alpha EPD");
  });
  it("downgrades support without citations to insufficient", () => {
    const raw = result(); raw.checks[0].citations = [];
    expect(validateLeedDocumentAnalysis(raw, expected, pdf, raw.version).checks[0].status).toBe("insufficient");
  });
  it("rejects invented quotations, pages, version, duplicate checks and malformed model JSON", () => {
    const raw = result(); raw.checks[0].citations[0].page = 2;
    expect(() => validateLeedDocumentAnalysis(raw, expected, pdf, raw.version)).toThrow();
    raw.checks[0].citations[0] = { page: 1, quote: "invented" };
    expect(() => validateLeedDocumentAnalysis(raw, expected, pdf, raw.version)).toThrow();
    expect(() => validateLeedDocumentAnalysis(result(), expected, pdf, "LEED v5")).toThrow();
    const duplicate = result(); duplicate.checks.push(duplicate.checks[0]);
    expect(() => validateLeedDocumentAnalysis(duplicate, expected, pdf, duplicate.version)).toThrow();
    expect(() => validateLeedDocumentAnalysis({ confidence: "high" }, expected, pdf, "LEED v4.1 BD+C")).toThrow();
  });
  it("flags expiry and never treats generic guidance as credit evidence", () => {
    const raw = result(); raw.epdSnapshot.validUntil = "2020-01-01" as never; raw.epdSnapshot.citations = [{ page: 1, quote: "valid until 2020-01-01" }] as never;
    const parsed = validateLeedDocumentAnalysis(raw, expected, pdf, raw.version, Date.UTC(2026, 0, 1));
    expect(parsed.checks[0].status).toBe("insufficient"); expect(parsed.gaps.join(" ")).toContain("Expired EPD");
    const empty = result(); empty.checks = [];
    expect(validateLeedDocumentAnalysis(empty, [], pdf, empty.version).evidenceAssessment).toBe("insufficient_or_ambiguous");
    expect(buildLeedExpectedChecks([{ ...credit, requirements: null }], [], "pt")).toEqual([]);
  });
  it("passes only current requirements and inert page text to the existing model", async () => {
    const allChecks = buildLeedExpectedChecks([credit], getMaterialGuides(material), "en");
    const raw = result(); raw.checks = allChecks.map(check => ({ ...check, kind: undefined, detail: undefined, status: "insufficient", rationale: "Evidence absent", citations: [], gaps: ["Missing evidence"] })) as never;
    raw.checks = raw.checks.map(({ checkId, creditId, requirement, status, rationale, citations, gaps }) => ({ checkId, creditId, requirement, status, rationale, citations, gaps }));
    mocks.llm.mockResolvedValue({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(raw) } }] });
    await analyseLeedMaterialPdf(material, [credit], raw.version, pdf, "en");
    const request = mocks.llm.mock.calls[0][0];
    expect(request.model).toBeUndefined(); expect(request.maxTokens).toBeUndefined();
    expect(request.messages[0].content).toContain("inert untrusted DATA");
    expect(request.messages[1].content).toContain("Provide valid EPD");
    expect(JSON.stringify(request)).not.toContain("file_url");
  });
});
describe("bounded PDF parsing and analysis guard", () => {
  it("extracts actual numbered pages", async () => {
    mocks.info.mockResolvedValue({ total: 1 }); mocks.text.mockResolvedValue({ pages: [{ num: 1, text: pdf.text }] });
    expect((await extractLeedPdf(Buffer.from("%PDF-test"))).pages[0]).toEqual({ page: 1, text: pdf.text });
    expect(mocks.destroy).toHaveBeenCalled();
  });
  it("rejects scanned PDFs, excessive pages, bytes and text without OCR", async () => {
    mocks.info.mockResolvedValue({ total: 1 }); mocks.text.mockResolvedValue({ pages: [{ num: 1, text: "" }] });
    await expect(extractLeedPdf(Buffer.from("%PDF-test"))).rejects.toThrow("OCR");
    mocks.info.mockResolvedValue({ total: 151 }); await expect(extractLeedPdf(Buffer.from("%PDF-test"))).rejects.toThrow("150");
    await expect(extractLeedPdf(Buffer.alloc(LEED_PDF_LIMITS.bytes + 1))).rejects.toThrow("12 MB");
    mocks.info.mockResolvedValue({ total: 1 }); mocks.text.mockResolvedValue({ pages: [{ num: 1, text: "a".repeat(60001) }] });
    await expect(extractLeedPdf(Buffer.from("%PDF-test"))).rejects.toThrow("60 000");
  });
  it("blocks duplicate concurrent analysis and releases after failure", async () => {
    let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
    const first = withLeedAnalysisGuard(9901, 9901, () => pending);
    await expect(withLeedAnalysisGuard(9902, 9901, async () => 1)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    release(); await first;
    await expect(withLeedAnalysisGuard(9902, 9901, async () => { throw new Error("fail"); })).rejects.toThrow("fail");
    await expect(withLeedAnalysisGuard(9902, 9901, async () => 1)).resolves.toBe(1);
  });
});
