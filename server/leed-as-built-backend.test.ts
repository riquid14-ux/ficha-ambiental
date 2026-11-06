import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { TrpcContext } from "./_core/context";
import type { LeedCredit, LeedMaterial, LeedMaterialDocument } from "../drizzle/schema";

const mocks = vi.hoisted(() => ({ database: null as any, llm: vi.fn(), assignments: vi.fn(), audit: vi.fn(), read: vi.fn(), extract: vi.fn(), update: vi.fn(), race: null as null | (() => void) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => mocks.database }));
vi.mock("drizzle-orm", async original => ({ ...await original<typeof import("drizzle-orm")>(), eq: (column: any, value: any) => ({ column, value }), and: (...conditions: any[]) => ({ conditions }) }));
vi.mock("./ai-gateway", () => ({ callApprovedAi: mocks.llm, getApprovedAiConfig: () => ({ provider: "azure_openai", deployment: "test-deployment" }) }));
vi.mock("./db", async original => {
  const db = await original<typeof import("./db")>();
  return { ...db, getProjectById: vi.fn(async () => ({ id: 31 })), getUserProjects: mocks.assignments, insertAuditLog: mocks.audit,
    updateLeedMaterial: mocks.update.mockImplementation(async (...args: Parameters<typeof db.updateLeedMaterial>) => { mocks.race?.(); return db.updateLeedMaterial(...args); }) };
});
vi.mock("./leed-material-analysis", async original => ({ ...await original<typeof import("./leed-material-analysis")>(), readLeedStoredPdf: mocks.read, extractLeedPdf: mocks.extract }));
import { appRouter } from "./routers";
import * as db from "./db";
import { leedCertifications, leedCredits, leedMaterials, leedMaterialDocuments, leedMaterialEvents } from "../drizzle/schema";
import { materialAnalysisContext } from "../shared/leed-as-built";
import { buildLeedExpectedChecks, leedDocumentAnalysisLiveSchema, leedDocumentAnalysisSchema, validateLeedDocumentAnalysis, assertLeedMaterialConformEvidence } from "./leed-material-analysis";

const version = "LEED v4.1 BD+C";
const actor = { id: 7999, name: "Human reviewer" };
const requirement = { id: "flow", requirement: "Caudal à pressão declarada", source: "Projeto de execução P-42", revision: "R3", operator: "max" as const, value: 6, unit: "L/min" };
const credit = { id: 61, certificationId: 21, title: "Water evidence", itemCode: "WE", requirements: "Provide the registered product test", deliverables: "Test report", sourceEvidenceUrl: "https://example.com/spec", updatedAt: new Date("2026-01-01") } as LeedCredit;
const base = { id: 11, certificationId: 21, buildingArea: "agua", elementName: "Torneira", materialFamily: "water fixtures", productName: "Model Alpha-42", manufacturer: "Manufacturer A", supplier: "Supplier A", recordStatus: "installed", quantity: "1", quantityUnit: "unit", creditIdsJson: "[61]", metadataJson: JSON.stringify({ identityConfirmed: true, location: "Level 1 bathroom", installationReference: "Site record 123", installationResponsible: "Installer A", installationDate: "2026-03-02", asBuiltRequirements: [requirement] }), technicalStatus: "under_review", assessorConclusion: "Previous human conclusion", assessorConfidence: null, updatedAt: new Date("2026-03-02") } as LeedMaterial;
const pdf = { pageCount: 1, pages: [{ page: 1, text: "Model Alpha-42 Manufacturer A declared flow 8 L/min at 3 bar. Carbon -2 kgCO2e. Zero 0 L/min." }], text: "Model Alpha-42 Manufacturer A declared flow 8 L/min at 3 bar. Carbon -2 kgCO2e. Zero 0 L/min." };
const emptyEpd = { epdNumber: null, productName: null, productGrade: null, manufacturer: null, validUntil: null, declaredUnit: null, gwpA1A3: null, module: null, gwpIndicator: null, reference: null, source: null, verificationNote: null, serviceLifeYears: null, citations: [] };
function analysis(material = base, credits = [credit]): any {
  return { documentSummary: "Supplier declaration", findings: [], evidenceAssessment: "does_not_support_requirement", confidence: 90, gaps: ["Human must justify any override"], humanReviewRequired: true, version, missingData: [],
    checks: buildLeedExpectedChecks(credits, [], "pt", material).map(item => ({ checkId: item.checkId, creditId: item.creditId, requirement: item.requirement, status: "does_not_support", rationale: "Supplier conflict", citations: [{ page: 1, quote: "8 L/min" }], gaps: [], extractedValue: item.limit ? 8 : null, extractedUnit: item.limit ? "L/min" : null })), epdSnapshot: emptyEpd, context: materialAnalysisContext(material, version, credits) };
}
function document(material = base, credits = [credit]): LeedMaterialDocument {
  return { id: 41, materialId: material.id, fileKey: "leed/materials/31/11/source.pdf", filename: "source.pdf", analysisStatus: "completed", analysisJson: JSON.stringify(analysis(material, credits)), analysedAt: new Date(), uploadedAt: new Date() } as LeedMaterialDocument;
}
let rows: Map<any, any[]>;
let failEvent = false;
let nextId = 100;
const clone = (value: any) => ({ ...value });
function matches(row: any, filter: any): boolean { return filter?.conditions ? filter.conditions.every((item: any) => matches(row, item)) : !filter || row[filter.column.name] === filter.value; }
function database() {
  const fake: any = {
    select: () => ({ from: (table: any) => { let filter: any; let limit = Infinity; const query: any = { where: (value: any) => { filter = value; return query; }, limit: (value: number) => { limit = value; return query; }, for: () => query, orderBy: () => query, then: (resolve: any, reject: any) => Promise.resolve((rows.get(table) || []).filter(row => matches(row, filter)).slice(0, limit).map(clone)).then(resolve, reject) }; return query; } }),
    insert: (table: any) => ({ values: async (value: any) => { if (failEvent && table === leedMaterialEvents) throw new Error("Event failure"); const id = nextId++; rows.set(table, [...(rows.get(table) || []), { id, ...value }]); return [{ insertId: id }]; } }),
    update: (table: any) => ({ set: (patch: any) => ({ where: async (filter: any) => { rows.set(table, (rows.get(table) || []).map(row => matches(row, filter) ? { ...row, ...patch } : row)); } }) }),
    transaction: async (task: any) => { const before = new Map(Array.from(rows.entries()).map(([table, values]) => [table, values.map(clone)])); try { return await task(fake); } catch (error) { rows = before; throw error; } },
  };
  return fake;
}
function caller(role = "pm") { return appRouter.createCaller({ user: { id: actor.id, role, totpEnabled: 1, name: actor.name, fullName: actor.name, createdAt: new Date() }, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext); }
const review = { materialId: 11, technicalStatus: "conform" as const, conclusion: "I verified installation and justify overriding the supplier conflict using the signed project record.", documentIds: [41], evidenceReference: "Signed project record P-42 R3", confirmed: true };
beforeEach(() => {
  vi.clearAllMocks(); mocks.race = null; failEvent = false;
  process.env.DATABASE_URL = "mysql://mock-only/not-a-real-database";
  rows = new Map([[leedMaterials, [clone(base)]], [leedCertifications, [{ id: 21, projectId: 31, leedSystem: version }]], [leedCredits, [clone(credit)]], [leedMaterialDocuments, [document()]], [leedMaterialEvents, []]]);
  if (!mocks.database) mocks.database = database();
  mocks.assignments.mockResolvedValue([{ projectId: 31, accessModules: '["documentacao"]' }]); mocks.audit.mockResolvedValue(undefined); mocks.read.mockResolvedValue(Buffer.from("PDF")); mocks.extract.mockResolvedValue(pdf);
  mocks.llm.mockImplementation(async request => { const data = JSON.parse(request.messages[1].content); const raw = analysis(); delete raw.context; raw.version = data.version; raw.checks = data.expectedChecks.map((item: any) => ({ checkId: item.checkId, creditId: item.creditId, requirement: item.requirement, status: "supports", rationale: "Model arithmetic is not authoritative", citations: [{ page: 1, quote: "8 L/min" }], gaps: [], extractedValue: item.limit ? 8 : null, extractedUnit: item.limit ? "L/min" : null })); return { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(raw) } }] }; });
});

describe("as-built expected checks and server comparison", () => {
  it("adds literal as-built requirements, source/revision and only explicitly registered numeric limits", () => {
    const checks = buildLeedExpectedChecks([credit], [], "en", base);
    expect(checks[1]).toMatchObject({ checkId: "asbuilt:flow", creditId: null, requirement: requirement.requirement, kind: "as_built_requirement", source: requirement.source, revision: "R3", limit: requirement });
    expect(checks[0].limit).toBeUndefined();
    expect(buildLeedExpectedChecks([credit], [], "en")).toHaveLength(1);
  });
  it("keeps legacy schemas optional while every live output property is required and context is excluded", () => {
    const raw = analysis(); delete raw.context; raw.checks.forEach((check: any) => { delete check.extractedValue; delete check.extractedUnit; });
    expect(leedDocumentAnalysisSchema.safeParse(raw).success).toBe(true);
    expect(leedDocumentAnalysisLiveSchema.safeParse(raw).success).toBe(false);
    const schema: any = z.toJSONSchema(leedDocumentAnalysisLiveSchema);
    const walk = (node: any) => { if (!node || typeof node !== "object") return; if (node.type === "object") { expect(node.additionalProperties).toBe(false); expect([...(node.required || [])].sort()).toEqual(Object.keys(node.properties).sort()); } Object.values(node).forEach(value => Array.isArray(value) ? value.forEach(walk) : walk(value)); };
    walk(schema); expect(schema.properties.context).toBeUndefined();
  });
  it("overrules fabricated support with a quoted failing max and server-owned source/comparison", () => {
    const raw = analysis(); raw.checks[1].status = "supports"; raw.checks[1].source = "invented"; raw.checks[1].comparison = "8 <= 6";
    const parsed = validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([credit], [], "pt", base), pdf, version);
    expect(parsed.checks[1]).toMatchObject({ status: "does_not_support", source: `${requirement.source} · rev. R3` }); expect(parsed.checks[1].comparison).toContain("<= 6 L/min"); expect(parsed.checks[1].rationale).toBe(parsed.checks[1].comparison);
  });
  it("rejects a quote on the wrong existing page even when present elsewhere in the PDF", () => {
    const raw = analysis(); raw.checks[1].citations[0].page = 2;
    const pages = { ...pdf, pageCount: 2, pages: [...pdf.pages, { page: 2, text: "Other unrelated page" }] };
    expect(() => validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([credit], [], "pt", base), pages, version)).toThrow("Unverifiable page quotation");
  });
  it.each([
    { value: null, unit: "L/min", quotes: ["8 L/min"] },
    { value: 8, unit: "m3/h", quotes: ["8 L/min"] },
    { value: 8, unit: "L/min", quotes: ["8", "L/min"] },
    { value: 8, unit: "L/min", quotes: ["3 bar"] },
  ])("forces insufficient for absent/mismatched units or non-literal joint citation %j", ({ value, unit, quotes }) => {
    const raw = analysis(); Object.assign(raw.checks[1], { status: "not_applicable", extractedValue: value, extractedUnit: unit, citations: quotes.map(quote => ({ page: 1, quote })) });
    expect(validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([credit], [], "pt", base), pdf, version).checks[1].status).toBe("insufficient");
  });
  it.each([ ["min", 8, 8, "supports"], ["equal", 8, 8, "supports"], ["equal", 6, 8, "does_not_support"], ["max", 0, 0, "supports"] ])("handles %s without model arithmetic", (operator, limit, value, status) => {
    const material = { ...base, creditIdsJson: "[]", metadataJson: JSON.stringify({ asBuiltRequirements: [{ ...requirement, operator, value: limit }] }) };
    const raw = analysis(material, []); Object.assign(raw.checks[0], { extractedValue: value, extractedUnit: "L/min", citations: [{ page: 1, quote: `${value} L/min` }], status: "supports" });
    expect(validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([], [], "pt", material), pdf, version).checks[0].status).toBe(status);
  });
  it.each(["insufficient", "not_applicable"])("never promotes %s with a passing number but uncertain test age/application", status => {
    const material = { ...base, metadataJson: JSON.stringify({ asBuiltRequirements: [{ ...requirement, requirement: "Resistência aos 28 dias", unit: "MPa", operator: "min", value: 30 }] }) };
    const raw = analysis(material); Object.assign(raw.checks[1], { status, rationale: "Value is measured at 7 days, not confirmed at 28 days", extractedValue: 35, extractedUnit: "MPa", citations: [{ page: 1, quote: "35 MPa at 7 days" }] });
    const scopedPdf = { pageCount: 1, text: "35 MPa at 7 days; declared flow 8 L/min", pages: [{ page: 1, text: "35 MPa at 7 days; declared flow 8 L/min" }] };
    const parsed = validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([credit], [], "pt", material), scopedPdf, version);
    expect(parsed.checks[1].status).toBe("insufficient"); expect(parsed.checks[1].gaps.join(" ")).toContain("test conditions");
  });
  it("compares a negative declared carbon value without conversion or clamping", () => {
    const material = { ...base, metadataJson: JSON.stringify({ asBuiltRequirements: [{ ...requirement, unit: "kgCO2e", operator: "max", value: 0 }] }) };
    const raw = analysis(material); Object.assign(raw.checks[1], { extractedValue: -2, extractedUnit: "kgCO2e", citations: [{ page: 1, quote: "-2 kgCO2e" }] });
    expect(validateLeedDocumentAnalysis(raw, buildLeedExpectedChecks([credit], [], "pt", material), pdf, version).checks[1].status).toBe("supports");
  });
});

describe("human as-built conformity contract", () => {
  it("accepts an explicit documented human override of unfavourable AI, with audit snapshots", async () => {
    await expect(caller().leed.reviewMaterial(review)).resolves.toEqual({ success: true });
    expect(rows.get(leedMaterials)![0]).toMatchObject({ technicalStatus: "conform", assessorConclusion: review.conclusion });
    const snapshot = JSON.parse(rows.get(leedMaterialEvents)![0].snapshotJson);
    expect(snapshot).toMatchObject({ confirmed: true, documentIds: [41], evidenceReference: review.evidenceReference, context: materialAnalysisContext(base, version, [credit]) }); expect(snapshot.before.assessorConclusion).toBe(base.assessorConclusion); expect(snapshot.selectedDocuments[0].id).toBe(41);
  });
  it.each([{ confirmed: false }, { confirmed: undefined }, { evidenceReference: " " }, { documentIds: [] }, { documentIds: [41, 41] }])("rejects incomplete or ambiguous explicit evidence %j", async patch => {
    await expect(caller().leed.reviewMaterial({ ...review, ...patch })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(rows.get(leedMaterialEvents)).toHaveLength(0);
  });
  it.each(["location", "installationDate", "installationReference", "installationResponsible", "identityConfirmed"]) ("requires %s for installed conformity", async field => {
    const material = clone(base); const metadata = JSON.parse(material.metadataJson); delete metadata[field]; material.metadataJson = JSON.stringify(metadata); rows.set(leedMaterials, [material]); rows.set(leedMaterialDocuments, [document(material)]);
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["productName", "manufacturer"]) ("rejects missing real %s even if confirmed", async field => {
    const material = { ...base, [field]: "to confirm" }; rows.set(leedMaterials, [material]); rows.set(leedMaterialDocuments, [document(material)]);
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("rejects generic guides without registered linked/as-built requirements", async () => {
    const material = { ...base, creditIdsJson: "[]", metadataJson: JSON.stringify({ ...JSON.parse(base.metadataJson!), asBuiltRequirements: [] }) }; rows.set(leedMaterials, [material]); rows.set(leedMaterialDocuments, [document(material, [])]);
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["queued", "failed", "not_requested"]) ("rejects %s document analysis", async status => {
    rows.get(leedMaterialDocuments)![0].analysisStatus = status;
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("rejects another material's document before review, even for non-conform", async () => {
    rows.get(leedMaterialDocuments)![0].materialId = 12;
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().leed.reviewMaterial({ ...review, technicalStatus: "non_conform" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["product", "version", "requirements", "revision"]) ("rejects stale %s context", async reason => {
    if (reason === "product") rows.get(leedMaterials)![0].productName = "Other model";
    if (reason === "version") rows.get(leedCertifications)![0].leedSystem = "LEED v5";
    if (reason === "requirements") rows.get(leedCredits)![0].requirements = "Changed current project requirement";
    if (reason === "revision") { const metadata = JSON.parse(base.metadataJson!); metadata.asBuiltRequirements[0].revision = "R4"; rows.get(leedMaterials)![0].metadataJson = JSON.stringify(metadata); }
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["missing", "duplicate", "literal", "malformed"]) ("rejects %s checks even with freshly matching context", async kind => {
    const raw = analysis(); if (kind === "missing") raw.checks.pop(); if (kind === "duplicate") raw.checks.push(raw.checks[0]); if (kind === "literal") raw.checks[1].requirement = "Model invented requirement"; if (kind === "malformed") raw.checks[1].status = "approved";
    rows.get(leedMaterialDocuments)![0].analysisJson = JSON.stringify(raw);
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["ee", "eep", "observador", "raa"]) ("denies %s review before evidence IO", async role => {
    await expect(caller(role).leed.reviewMaterial(review)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(mocks.update).not.toHaveBeenCalled();
  });
  it("denies another project and read-only documentation assignment", async () => {
    mocks.assignments.mockResolvedValue([{ projectId: 32, accessModules: '["documentacao"]' }]); await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "FORBIDDEN" });
    mocks.assignments.mockResolvedValue([{ projectId: 31, accessModules: '["dashboard"]' }]); await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("keeps backward-compatible non-conform review without confirmation or AI", async () => {
    await expect(caller().leed.reviewMaterial({ materialId: 11, technicalStatus: "non_conform", conclusion: "Human rejected this product for a documented reason" })).resolves.toEqual({ success: true });
  });
  it.each(["product", "credit", "version", "upload", "reanalysis"]) ("prevents %s race in locked callback", async reason => {
    mocks.race = () => { if (reason === "product") rows.get(leedMaterials)![0].productName = "Other model"; if (reason === "credit") rows.get(leedCredits)![0].requirements = "Concurrent requirement"; if (reason === "version") rows.get(leedCertifications)![0].leedSystem = "LEED v5"; if (reason === "upload") rows.get(leedMaterialDocuments)!.push({ id: 42, materialId: 11, fileKey: "new.pdf", analysisStatus: "not_requested" }); if (reason === "reanalysis") rows.get(leedMaterialDocuments)![0].analysisJson += " "; };
    await expect(caller().leed.reviewMaterial(review)).rejects.toMatchObject({ code: "CONFLICT" }); expect(rows.get(leedMaterialEvents)).toHaveLength(0); expect(rows.get(leedMaterials)![0].technicalStatus).toBe("under_review");
  });
  it("rolls back human decision if append-only event fails", async () => {
    failEvent = true; await expect(caller().leed.reviewMaterial(review)).rejects.toThrow("Event failure"); expect(rows.get(leedMaterials)![0].technicalStatus).toBe("under_review");
  });
  it("allows proposed material without installation trace but still requires confirmed identity", () => {
    const material = { ...base, recordStatus: "proposed" as const, metadataJson: JSON.stringify({ identityConfirmed: true, asBuiltRequirements: [requirement] }) };
    expect(() => assertLeedMaterialConformEvidence(material, [document(material)], [credit], version, review)).not.toThrow();
  });
});

describe("context persistence, byte limits and append-only evidence", () => {
  it("attaches server context after validated LLM output and never auto-approves", async () => {
    const result = await caller().leed.analyseMaterialDocument({ documentId: 41, language: "pt" });
    expect(result.review.context).toEqual(materialAnalysisContext(base, version, [credit])); expect(result.review.checks.find(check => check.checkId === "asbuilt:flow")?.status).toBe("does_not_support");
    expect(mocks.llm.mock.calls[0][0]).toMatchObject({ purpose: "leed_material_document", actor: { id: actor.id }, entityId: 41 }); expect(JSON.parse(rows.get(leedMaterialDocuments)![0].analysisJson).context).toEqual(result.review.context); expect(rows.get(leedMaterials)![0].assessorConclusion).toBe(base.assessorConclusion);
    expect(rows.get(leedMaterialEvents)!.map(event => event.eventType)).toEqual(["analysis_started", "analysis_completed"]);
  });
  it("rejects an oversized final enriched analysis and retains previous analysis/history", async () => {
    const metadata = JSON.parse(base.metadataJson!); metadata.verificationNote = "n".repeat(4000); metadata.asBuiltRequirements = Array.from({ length: 20 }, (_, index) => ({ ...requirement, id: `r${index}`, requirement: "r".repeat(900), source: "s".repeat(300), revision: "v".repeat(50), operator: "documentary", value: null, unit: "" }));
    Object.assign(rows.get(leedMaterials)![0], { buildingArea: "unmapped", elementName: "Product", materialFamily: "generic", metadataJson: JSON.stringify(metadata) });
    const previous = rows.get(leedMaterialDocuments)![0].analysisJson;
    await expect(caller().leed.analyseMaterialDocument({ documentId: 41 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("contexto excede 60 KB") });
    expect(mocks.llm).toHaveBeenCalledOnce();
    expect(rows.get(leedMaterialDocuments)![0].analysisJson).toBe(previous); expect(rows.get(leedMaterialEvents)!.map(event => event.eventType)).toEqual(["analysis_started", "analysis_failed"]);
  });
  it("guards direct DB writes at 60,000 bytes without deleting old data", async () => {
    const previous = rows.get(leedMaterialDocuments)![0].analysisJson;
    await expect(db.recordLeedMaterialDocumentAnalysis(41, { analysisStatus: "completed", analysisJson: "é".repeat(30001) }, actor, "analysis_completed")).rejects.toThrow("60 KB"); expect(rows.get(leedMaterialDocuments)![0].analysisJson).toBe(previous); expect(rows.get(leedMaterialEvents)).toHaveLength(0);
  });
  it("new uploads invalidate even human conformity but retain previous conclusion in append-only snapshots", async () => {
    rows.get(leedMaterials)![0].technicalStatus = "conform";
    await db.createLeedMaterialDocument({ materialId: 11, fileKey: "new.pdf", filename: "new.pdf", fileSize: 12, mimeType: "application/pdf", uploadedBy: actor.id }, actor);
    expect(rows.get(leedMaterials)![0]).toMatchObject({ technicalStatus: "under_review", assessorConclusion: base.assessorConclusion });
    const snapshot = JSON.parse(rows.get(leedMaterialEvents)![0].snapshotJson); expect(snapshot.previousDecisionInvalidated).toBe(true); expect(snapshot.before.technicalStatus).toBe("conform"); expect(rows.get(leedMaterialDocuments)).toHaveLength(2);
  });
});
