import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(), values: vi.fn(), fetch: vi.fn(), read: vi.fn(), extract: vi.fn(), storage: vi.fn(),
  record: vi.fn(), update: vi.fn(), documentText: vi.fn(), project: vi.fn(),
}));
const material = { id: 11, certificationId: 21, productName: "Synthetic product", manufacturer: "Synthetic maker", buildingArea: "unmapped", elementName: "Product", materialFamily: "generic", recordStatus: "proposed", quantity: "1", creditIdsJson: "[]", metadataJson: JSON.stringify({ identityConfirmed: true, asBuiltRequirements: [{ id: "test", requirement: "Registered requirement", source: "Synthetic specification", revision: "R1", operator: "documentary", value: null, unit: "" }] }), technicalStatus: "evidence_pending", assessorConclusion: "Previous human conclusion" };
const document = { id: 41, materialId: 11, fileKey: "leed/materials/31/11/source.pdf", analysisStatus: "not_requested", analysisJson: null };
vi.mock("./db", async original => ({
  ...await original<typeof import("./db")>(), getDb: mocks.getDb, getProjectById: mocks.project,
  getProjectCompanies: vi.fn(async () => [{ companyId: 51 }]), getSubmissionForWeek: vi.fn(async () => null),
  getProjectMeasures: vi.fn(async () => []), getUserProjects: vi.fn(async () => [{ projectId: 31, accessModules: '["documentacao"]' }]),
  getLeedMaterialById: vi.fn(async () => ({ ...material })), getLeedCertificationById: vi.fn(async () => ({ id: 21, projectId: 31, leedSystem: "TEST LEED" })),
  getLeedCredits: vi.fn(async () => []), getLeedMaterialDocumentById: vi.fn(async () => ({ ...document })), getLeedMaterialDocuments: vi.fn(async () => [{ ...document }]),
  recordLeedMaterialDocumentAnalysis: mocks.record, updateLeedMaterial: mocks.update, insertAuditLog: vi.fn(async () => undefined),
}));
vi.mock("./file-sanitizer", () => ({ sanitizeFile: vi.fn(async () => ({ safe: true, threats: [] })) }));
vi.mock("./image-extractor", () => ({ extractDocumentText: mocks.documentText, extractImagesFromPdf: vi.fn(async () => []), extractImagesFromDocx: vi.fn(async () => []) }));
vi.mock("./storage", () => ({ storageGet: vi.fn(), storageGetSignedUrl: vi.fn(), storagePut: mocks.storage }));
vi.mock("./leed-material-analysis", async original => ({ ...await original<typeof import("./leed-material-analysis")>(), readLeedStoredPdf: mocks.read, extractLeedPdf: mocks.extract }));
import { appRouter } from "./routers";
const standard = STANDARD_CATALOG[0]; const requirement = standard.requirements[0];
const text = "Synthetic authorized readable document describing actual scope and environmental evidence.";
let actorId = 95000;
function caller(role = "admin") {
  const id = ++actorId;
  const context = { user: { id, role, name: "Synthetic actor", openId: "synthetic", totpEnabled: 1, mustChangePassword: 0, companyId: 51 }, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext;
  return { api: appRouter.createCaller(context), id };
}
const standardInput = { projectId: null, standardId: standard.id, requirementId: requirement.id, text, language: "en" as const };
const jointInput = { projectId: null, targets: [{ standardId: standard.id, requirementId: requirement.id }], text, language: "en" as const };
const importInput = { projectId: 31, companyId: 51, weekNumber: 1, year: 2026, destination: "review" as const, fileBase64: Buffer.from("%PDF-synthetic").toString("base64"), filename: "synthetic.pdf" };
const legacyInput = { projectId: 31, weekNumber: 1, year: 2026, pdfBase64: importInput.fileBase64, pdfFilename: importInput.filename };
const calls = [
  { purpose: "standards_document", run: (api: ReturnType<typeof caller>["api"]) => api.standards.analyse(standardInput), entity: "standards_checkpoints", entityId: null },
  { purpose: "standards_joint_document", run: (api: ReturnType<typeof caller>["api"]) => api.standards.analyseJoint(jointInput), entity: "standards_checkpoints", entityId: null },
  { purpose: "leed_material_document", run: (api: ReturnType<typeof caller>["api"]) => api.leed.analyseMaterialDocument({ documentId: 41, language: "en" }), entity: "leed_material_documents", entityId: 41 },
  { purpose: "weekly_import_preview", run: (api: ReturnType<typeof caller>["api"]) => api.submissions.analyzeImport(importInput), entity: "projects", entityId: 31 },
  { purpose: "weekly_import_legacy", run: (api: ReturnType<typeof caller>["api"]) => api.submissions.importPdf(legacyInput), entity: "projects", entityId: 31 },
];
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch);
  for (const [key, value] of Object.entries({ AI_PROVIDER: "azure_openai", AI_ALLOWED_HOSTS: "approved.example", AZURE_OPENAI_ENDPOINT: "https://approved.example", AZURE_OPENAI_DEPLOYMENT: "test-deployment", AZURE_OPENAI_API_VERSION: "test-version", AZURE_OPENAI_API_KEY: "test-key" })) vi.stubEnv(key, value);
  mocks.values.mockResolvedValue([{ affectedRows: 1 }]);
  mocks.getDb.mockResolvedValue({ insert: () => ({ values: mocks.values }), select: () => ({ from: () => ({ where: async () => [] }) }) });
  mocks.project.mockResolvedValue({ id: 31, enabledModules: null });
  mocks.read.mockResolvedValue(Buffer.from("synthetic")); mocks.extract.mockResolvedValue({ text, pages: [{ page: 1, text }], pageCount: 1 });
  mocks.documentText.mockResolvedValue(text); mocks.storage.mockResolvedValue({ url: "https://private.example/synthetic.pdf" });
  mocks.update.mockImplementation(async (_id, patch) => ({ ...material, ...(typeof patch === "function" ? patch({ ...material }) : patch) }));
  mocks.fetch.mockResolvedValue(new Response("SYNTHETIC private upstream body test-key", { status: 500 }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("five authenticated feature paths through the actual gateway", () => {
  it.each(calls)("$purpose propagates disabled without model egress or manufactured results", async feature => {
    vi.stubEnv("AI_PROVIDER", "disabled");
    await expect(feature.run(caller().api)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mocks.fetch).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.values.mock.calls.some(([row]) => row.action === "ai_request")).toBe(false);
    if (feature.purpose === "leed_material_document") { expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.record).not.toHaveBeenCalled(); }
  });
  it.each(calls)("$purpose audits real authenticated actor/entity and has exactly one upstream attempt", async feature => {
    const c = caller(); await expect(feature.run(c.api)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const auditRows = mocks.values.mock.calls.map(([row]) => row).filter(row => row.action === "ai_request" || row.action === "ai_response");
    expect(auditRows).toHaveLength(2);
    expect(auditRows[0]).toMatchObject({ userId: c.id, entity: feature.entity, entityId: feature.entityId });
    const request = JSON.parse(auditRows[0].newValue), response = JSON.parse(auditRows[1].newValue);
    expect(request).toMatchObject({ purpose: feature.purpose, actorId: c.id }); expect(request.correlationId).toBe(response.correlationId);
    expect(JSON.stringify(auditRows)).not.toContain(text); expect(JSON.stringify(auditRows)).not.toContain("private.example"); expect(JSON.stringify(auditRows)).not.toContain("test-key");
    const sent = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    expect(sent.model).toBe("test-deployment");
    if (feature.purpose.startsWith("weekly_import")) expect(sent.max_tokens).toBe(16384);
    else { expect(sent).not.toHaveProperty("max_tokens"); expect(sent.reasoning).toEqual({ effort: "medium" }); expect(sent.response_format.json_schema.strict).toBe(true); }
    expect(mocks.update).not.toHaveBeenCalled();
    if (feature.purpose === "leed_material_document") expect(mocks.record.mock.calls.map(call => call[1].analysisStatus)).toEqual(["queued", "failed"]);
  });
  it.each(calls)("$purpose rejects disallowed role before model gateway or storage IO", async feature => {
    await expect(feature.run(caller("observador").api)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.fetch).not.toHaveBeenCalled(); expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.storage).not.toHaveBeenCalled(); expect(mocks.values).not.toHaveBeenCalled();
  });
  it.each(["evidence_pending", "non_conform", "not_applicable"] as const)("disabled retains justified manual LEED %s", async technicalStatus => {
    vi.stubEnv("AI_PROVIDER", "disabled");
    await expect(caller().api.leed.reviewMaterial({ materialId: 11, technicalStatus, conclusion: "Synthetic documented human technical conclusion" })).resolves.toEqual({ success: true });
    expect(mocks.update).toHaveBeenCalledOnce(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("disabled does not permit conformity without completed current analysis", async () => {
    vi.stubEnv("AI_PROVIDER", "disabled");
    await expect(caller().api.leed.reviewMaterial({ materialId: 11, technicalStatus: "conform", conclusion: "Synthetic documented human technical conclusion", documentIds: [41], confirmed: true, evidenceReference: "Synthetic human reference" })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("sem análise concluída") });
    expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("does not accept a client actor as gateway identity", async () => {
    await expect(caller().api.standards.analyse({ ...standardInput, actor: { id: 1 } } as typeof standardInput)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
