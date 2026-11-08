import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  stored: vi.fn(),
  createDocument: vi.fn(),
  material: vi.fn(),
  certification: vi.fn(),
  credits: vi.fn(),
  project: vi.fn(),
  assignments: vi.fn(),
  history: vi.fn(),
  update: vi.fn(),
  document: vi.fn(),
  documents: vi.fn(),
  recordAnalysis: vi.fn(),
  readPdf: vi.fn(),
  extract: vi.fn(),
  analyse: vi.fn(),
  audit: vi.fn(),
  task: vi.fn(),
  updateTask: vi.fn(),
  updateCredit: vi.fn(),
  credit: vi.fn(),
}));
vi.mock("./ai-gateway", () => ({
  getApprovedAiConfig: vi.fn(() => ({
    provider: "azure_openai",
    deployment: "test-deployment",
  })),
}));
vi.mock("./db", async importOriginal => ({
  ...(await importOriginal<typeof import("./db")>()),
  createLeedMaterialDocument: mocks.createDocument,
  getLeedMaterialById: mocks.material,
  getLeedCertificationById: mocks.certification,
  getLeedCredits: mocks.credits,
  getProjectById: mocks.project,
  getUserProjects: mocks.assignments,
  getLeedMaterialHistory: mocks.history,
  updateLeedMaterial: mocks.update,
  getLeedMaterialDocumentById: mocks.document,
  getLeedMaterialDocuments: mocks.documents,
  recordLeedMaterialDocumentAnalysis: mocks.recordAnalysis,
  insertAuditLog: mocks.audit,
  getLeedTaskById: mocks.task,
  updateLeedTask: mocks.updateTask,
  updateLeedCredit: mocks.updateCredit,
  getLeedCreditById: mocks.credit,
}));
vi.mock("./leed-material-analysis", async importOriginal => ({
  ...(await importOriginal<typeof import("./leed-material-analysis")>()),
  readLeedStoredPdf: mocks.readPdf,
  extractLeedPdf: mocks.extract,
  analyseLeedMaterialPdf: mocks.analyse,
}));
vi.mock("./storage", () => ({ storagePut: mocks.stored }));
vi.mock("./file-sanitizer", () => ({
  sanitizeFile: vi.fn(async () => ({ safe: true, threats: [] })),
}));
import { appRouter } from "./routers";
const base = {
  id: 11,
  certificationId: 21,
  productName: "Product",
  buildingArea: "estrutura",
  elementName: "Concrete",
  creditIdsJson: "[]",
  metadataJson: null,
  quantity: "0",
  technicalStatus: "conform",
  assessorConclusion: "Existing human decision",
  assessorConfidence: null,
};
function caller(role = "pm", projectId = 31) {
  mocks.assignments.mockResolvedValue([
    { projectId, accessModules: '["documentacao"]' },
  ]);
  return appRouter.createCaller({
    user: {
      id: 999,
      role,
      totpEnabled: 1,
      fullName: "Human reviewer",
      name: "Human reviewer",
      createdAt: new Date(),
    },
    req: { protocol: "https", headers: {} },
    res: {},
  } as unknown as TrpcContext);
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.material.mockResolvedValue(base);
  mocks.certification.mockResolvedValue({
    id: 21,
    projectId: 31,
    leedSystem: "LEED v4.1 BD+C",
  });
  mocks.project.mockResolvedValue({ id: 31 });
  mocks.credits.mockResolvedValue([]);
  mocks.history.mockResolvedValue([
    { id: 1, materialId: 11, certificationId: 21 },
  ]);
  mocks.update.mockImplementation(async (_id, patch) => ({
    ...base,
    ...(typeof patch === "function" ? patch(base) : patch),
  }));
  mocks.document.mockResolvedValue({
    id: 41,
    materialId: 11,
    fileKey: "leed/materials/31/11/source.pdf",
  });
  mocks.documents.mockResolvedValue([]);
  mocks.audit.mockResolvedValue(undefined);
  mocks.readPdf.mockResolvedValue(Buffer.from("PDF"));
  mocks.extract.mockResolvedValue({ pageCount: 1 });
  mocks.analyse.mockResolvedValue({
    documentSummary: "AI summary",
    confidence: 90,
    evidenceAssessment: "insufficient_or_ambiguous",
    humanReviewRequired: true,
    checks: [],
  });
  mocks.task.mockResolvedValue({
    id: 51,
    certificationId: 21,
    title: "[LEED-CHECK:test] Checklist",
    status: "not_started",
    completionNote: null,
    externalReferenceUrl: null,
  });
  mocks.updateTask.mockImplementation(async (_id, patch) =>
    patch(await mocks.task())
  );
  mocks.credit.mockResolvedValue({
    id: 61,
    certificationId: 21,
    creditType: "credit",
    sourceEvidenceUrl: null,
    projectComments: null,
  });
});
describe("LEED backend project authorization", () => {
  it("denies unauthenticated and non-workspace roles", async () => {
    const anon = appRouter.createCaller({
      user: null,
      req: {},
      res: {},
    } as TrpcContext);
    await expect(
      anon.leed.materialHistory({ materialId: 11 })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller("observador").leed.materialHistory({ materialId: 11 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.history).not.toHaveBeenCalled();
  });
  it("denies history, update and analysis from another project before IO", async () => {
    const denied = caller("pm", 32);
    await expect(
      denied.leed.materialHistory({ materialId: 11 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      denied.leed.updateMaterial({ materialId: 11, quantity: 0 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      denied.leed.analyseMaterialDocument({ documentId: 41 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.history).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });
  it("denies PM without documentation-module permission", async () => {
    const pm = caller();
    mocks.assignments.mockResolvedValue([
      { projectId: 31, accessModules: '["timeline"]' },
    ]);
    await expect(
      pm.leed.materialHistory({ materialId: 11 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("reads scoped history and rejects credit links from another certification", async () => {
    const pm = caller();
    await expect(
      pm.leed.materialHistory({ materialId: 11 })
    ).resolves.toHaveLength(1);
    expect(mocks.history).toHaveBeenCalledWith(11, 21);
    await expect(
      pm.leed.updateMaterial({ materialId: 11, creditIds: [999] })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("resets human assessment when product identity changes, in an event-backed update", async () => {
    const updated = await caller().leed.updateMaterial({
      materialId: 11,
      productName: "New product",
      metadata: { declaredUnit: "kg", gwpA1A3: 0 },
    });
    expect(updated.material).toMatchObject({
      technicalStatus: "evidence_pending",
      assessorConclusion: null,
    });
    expect(mocks.update.mock.calls[0][2]).toMatchObject({ id: 999 });
    expect(mocks.update.mock.calls[0][3]).toBe("updated");
  });
  it("retains the human conclusion during AI analysis and records both attempt stages", async () => {
    const output = await caller().leed.analyseMaterialDocument({
      documentId: 41,
      language: "en",
    });
    expect(output.review.humanReviewRequired).toBe(true);
    expect(mocks.analyse.mock.calls[0][4]).toBe("en");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordAnalysis.mock.calls.map(call => call[3])).toEqual([
      "analysis_started",
      "analysis_completed",
    ]);
    expect(
      mocks.recordAnalysis.mock.calls[1][4].materialAtAnalysis
        .assessorConclusion
    ).toBe("Existing human decision");
  });
  it("records a failed attempt without clearing prior analysis fields", async () => {
    mocks.extract.mockRejectedValue(new Error("parse failure"));
    await expect(
      caller().leed.analyseMaterialDocument({ documentId: 41 })
    ).rejects.toMatchObject({ code: "BAD_GATEWAY" });
    expect(mocks.recordAnalysis.mock.calls[1][1]).toEqual({
      analysisStatus: "failed",
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("validates language and prevents ungrounded manual material conformity", async () => {
    await expect(
      caller().leed.analyseMaterialDocument({
        documentId: 41,
        language: "fr" as never,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().leed.reviewMaterial({
        materialId: 11,
        technicalStatus: "conform",
        conclusion: "A documented human decision",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.readPdf).not.toHaveBeenCalled();
  });
});
describe("LEED credit and delivery checklist human completion", () => {
  it("requires evidence and a decision before marking a credit conform", async () => {
    await expect(
      caller().leed.updateCredit({
        creditId: 61,
        technicalStatus: "conform",
        projectComments: "A documented human decision",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    mocks.credit.mockResolvedValue({
      id: 61,
      certificationId: 21,
      creditType: "credit",
      sourceEvidenceUrl: "https://acc.example/doc",
      projectComments: "A documented human decision",
    });
    await expect(
      caller().leed.updateCredit({ creditId: 61, technicalStatus: "conform" })
    ).resolves.toEqual({ success: true });
  });
  it("rejects checklist completion without HTTPS evidence and a >=15 character note", async () => {
    await expect(
      caller().leed.updateTask({
        taskId: 51,
        status: "done",
        completionNote: "A complete signed decision",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().leed.updateTask({
        taskId: 51,
        status: "done",
        externalReferenceUrl: "https://acc.example/doc",
        completionNote: "short",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().leed.updateTask({
        taskId: 51,
        status: "done",
        externalReferenceUrl: "https://acc.example/doc",
        completionNote: "A complete signed decision",
      })
    ).resolves.toEqual({ success: true });
  });
  it("requires a reason for not applicable, protects prefix and clears completion when reopened", async () => {
    await expect(
      caller().leed.updateTask({ taskId: 51, status: "not_applicable" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().leed.updateTask({ taskId: 51, title: "Rename away the marker" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller().leed.updateTask({
        taskId: 51,
        status: "not_applicable",
        completionNote: "Not applicable to this scope",
      })
    ).resolves.toEqual({ success: true });
    await caller().leed.updateTask({ taskId: 51, status: "in_progress" });
    const patch = mocks.updateTask.mock.calls.at(-1)![1](await mocks.task());
    expect(patch).toMatchObject({ completedAt: null, completedBy: null });
  });
});

describe("procurement category guard in real API callers", () => {
  it("refuses an old EVSE dossier linked to water before scan or conformity, without clearing history", async () => {
    const material = {
      ...base,
      metadataJson: JSON.stringify({ procurementCategoryId: "evse" }),
      creditIdsJson: "[62]",
    };
    mocks.material.mockResolvedValue(material);
    mocks.certification.mockResolvedValue({
      id: 21,
      projectId: 31,
      leedSystem: "LEED v4 BD+C: Data Centers",
    });
    mocks.credits.mockResolvedValue([
      {
        id: 61,
        certificationId: 21,
        title: "Green Vehicles",
        requirements: "Install EVSE at eligible parking spaces",
      },
      {
        id: 62,
        certificationId: 21,
        title: "Indoor Water Use Reduction",
        requirements: "Water requirement",
      },
    ]);
    await expect(
      caller().leed.analyseMaterialDocument({ documentId: 41 })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(
      caller().leed.reviewMaterial({
        materialId: 11,
        technicalStatus: "conform",
        conclusion: "This would be an incorrect approval",
      })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mocks.readPdf).not.toHaveBeenCalled();
    expect(mocks.analyse).not.toHaveBeenCalled();
    expect(mocks.recordAnalysis).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("still permits a human evidence-pending decision to record the legacy problem", async () => {
    const material = {
      ...base,
      metadataJson: JSON.stringify({ procurementCategoryId: "evse" }),
      creditIdsJson: "[62]",
    };
    mocks.material.mockResolvedValue(material);
    mocks.certification.mockResolvedValue({
      id: 21,
      projectId: 31,
      leedSystem: "LEED v4 BD+C: Data Centers",
    });
    mocks.credits.mockResolvedValue([
      {
        id: 62,
        certificationId: 21,
        title: "Indoor Water Use Reduction",
        requirements: "Water requirement",
      },
    ]);
    mocks.update.mockImplementation(async (_id, patch) => patch(material));
    await expect(
      caller().leed.reviewMaterial({
        materialId: 11,
        technicalStatus: "evidence_pending",
        conclusion: "Rever ligações da categoria antes de reanalisar",
      })
    ).resolves.toEqual({ success: true });
    expect(mocks.readPdf).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledOnce();
  });
});

describe("Direct procurement datasheet — private server upload", () => {
  it("accepts a scoped pending category and saves one private original without a fabricated product identity", async () => {
    mocks.material.mockResolvedValue({
      ...base,
      recordStatus: "to_verify",
      productName: null,
      manufacturer: null,
      metadataJson: JSON.stringify({
        procurementCategoryId: "facade-panels",
        identityConfirmed: false,
        assembly: {
          layers: [
            {
              id: "outer",
              role: "cladding",
              categoryId: "facade-panels",
              thicknessMM: 2.5,
            },
            {
              id: "core",
              role: "insulation",
              categoryId: "insulation",
              thicknessMM: 140,
            },
          ],
        },
      }),
    });
    mocks.stored.mockResolvedValue({
      key: "leed/materials/31/11/test-private.pdf",
      url: "/api/storage/object/leed/materials/31/11/test-private.pdf",
    });
    mocks.createDocument.mockResolvedValue(42);
    const result = await caller().leed.uploadMaterialDocument({
      materialId: 11,
      documentType: "datasheet",
      filename: "test-private.pdf",
      data: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
    });
    expect(result.id).toBe(42);
    expect(mocks.stored).toHaveBeenCalledTimes(1);
    expect(mocks.stored.mock.calls[0][0]).toMatch(/^leed\/materials\/31\/11\//);
    expect(mocks.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 11,
        fileKey: "leed/materials/31/11/test-private.pdf",
        uploadedBy: 999,
      }),
      expect.objectContaining({ id: 999 })
    );
    expect(mocks.analyse).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
