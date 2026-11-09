import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { assertWeeklyEvidenceEditable } from "./evidence-policy";
import { canEditWeeklyEvidence, weeklyEvidenceCopy } from "../client/src/lib/weekly-evidence-policy";

// DB/configuração/transportes isolados; schemas e guards LEED permanecem reais.
const isolated = vi.hoisted(() => {
  const db = {
    getSubmissionById: vi.fn(), getProjectById: vi.fn(), getUserProjects: vi.fn(),
    getProjectsForCompany: vi.fn(), getMeasureById: vi.fn(), getFileById: vi.fn(),
    getImageById: vi.fn(), getResponseById: vi.fn(), getDb: vi.fn(),
    upsertMeasureResponse: vi.fn(), addEvidenceFile: vi.fn(), addEvidenceImage: vi.fn(),
    deleteEvidenceFile: vi.fn(), deleteEvidenceImage: vi.fn(), insertAuditLog: vi.fn(),
  };
  const unexpectedDb = new Map<string, ReturnType<typeof vi.fn>>();
  const blockedFetch = vi.fn(() => { throw new Error("Rede proibida em T02"); });
  const sanitize = vi.fn();
  const storagePut = vi.fn();
  const storageDelete = vi.fn(() => { throw new Error("Apagar original proibido em T02"); });
  const safeInsert = vi.fn();
  const securityAudit = vi.fn();
  const securityInsert = vi.fn();
  const businessRecords: unknown[] = [];
  const ai = vi.fn(() => { throw new Error("LLM proibido em T02"); });
  return { db, unexpectedDb, blockedFetch, sanitize, storagePut, storageDelete,
    safeInsert, securityAudit, securityInsert, businessRecords, ai };
});
vi.mock("./db", () => new Proxy(isolated.db, {
  get(target, property) {
    if (property === "then") return undefined;
    if (typeof property !== "string") return Reflect.get(target, property);
    if (Object.hasOwn(target, property)) return Reflect.get(target, property);
    if (!isolated.unexpectedDb.has(property)) {
      isolated.unexpectedDb.set(property, vi.fn(() => {
        throw new Error(`Helper DB inesperado em T02: ${property}`);
      }));
    }
    return isolated.unexpectedDb.get(property);
  },
}));
vi.mock("./_core/env", () => ({ ENV: { runtimeMode: "test", publicBaseUrl: "https://example.invalid" } }));
vi.mock("./auth/session", () => ({ createLocalSessionToken: vi.fn() }));
vi.mock("./_core/mfa", () => ({ createMfaPendingToken: vi.fn(), getMfaPendingCookieOptions: vi.fn(), MFA_PENDING_COOKIE: "t02-fake-mfa", verifyMfaPendingRequest: vi.fn() }));
vi.mock("./auth-rate-limit", () => ({ assertAuthenticationAttemptAllowed: vi.fn(), clearAuthenticationFailures: vi.fn(), recordAuthenticationFailure: vi.fn() }));
vi.mock("./storage", () => ({ storageGet: vi.fn(), storageGetSignedUrl: vi.fn(), storagePut: isolated.storagePut, storageDelete: isolated.storageDelete }));
vi.mock("./file-sanitizer", () => ({ sanitizeFile: isolated.sanitize }));
vi.mock("./weekly-evidence-data", () => ({ insertWeeklyEvidenceFileSafely: isolated.safeInsert }));
vi.mock("./email", () => ({ sendFichaSubmittedNotification: vi.fn(), sendFichaReviewedNotification: vi.fn(), sendInvitationEmail: vi.fn() }));
vi.mock("./document-library", () => ({ canReadDocumentLibrary: vi.fn() }));
vi.mock("./health", () => ({ checkReadiness: vi.fn() }));
vi.mock("./ai-gateway", () => ({ getApprovedAiConfig: isolated.ai, callApprovedAi: isolated.ai }));
vi.mock("./_core/llm", () => ({ invokeLLM: isolated.ai }));
vi.mock("./leed-material-analysis", async importOriginal => {
  const actual = await importOriginal<typeof import("./leed-material-analysis")>();
  return { ...actual, analyseLeedMaterialPdf: isolated.ai,
    extractLeedPdf: isolated.ai, readLeedStoredPdf: isolated.ai };
});
// Routers alheios, incluindo T03 em alteração, não são o objeto destes testes.
vi.mock("./_core/systemRouter", () => ({ systemRouter: {} }));
vi.mock("./standards-router", () => ({ createStandardsRouter: () => ({}) }));
vi.mock("./standards-register-router", () => ({ createStandardsRegisterRouter: () => ({}) }));
vi.mock("./project-standards-router", () => ({ createProjectStandardsRouter: () => ({}) }));
vi.mock("./leed-site-reports-router", () => ({ createLeedSiteReportsRouter: () => ({}) }));
vi.mock("./standards-training-router", () => ({ standardsTrainingRouter: {} }));
vi.mock("./monthly-inspection-router", () => ({ createMonthlyInspectionRouter: () => ({}) }));
vi.mock("./reporting-control-router", () => ({ createReportingControlRouter: () => ({}) }));
vi.mock("./kpi-forecast-router", () => ({ createKpiForecastRouter: () => ({}) }));
vi.mock("./dashboard-intelligence-router", () => ({ createDashboardIntelligenceRouter: () => ({}) }));
vi.mock("./gamma-router", () => ({ createGammaRouter: () => ({}) }));
vi.mock("./sin01-certifications-router", () => ({ createSin01CertificationsRouter: () => ({}) }));

import { appRouter } from "./routers";
import { registerUploadRoutes } from "./upload";

const ids = { user: 992101, company: 992201, project: 992301, submission: 992401, measure: 992501, response: 992601, evidence: 992701 };
const fixedDate = new Date("2026-01-01T00:00:00.000Z");
const roles = ["admin", "dono_obra", "ee", "rap", "raa", "observador", "pm", "user", "ee_partner"] as const satisfies readonly User["role"][];
const routes = ["upload", "fileDelete", "imageDelete"] as const;
type Route = typeof routes[number];
const closedStates = ["submitted", "under_review", "approved"] as const;
const effectiveKey = `files/${ids.submission}/T02-fake-effective-unique.png`;
const privateUrl = `/api/storage/object/${effectiveKey}`;
// PNG sintético 1×1, sem metadados ou informação pessoal.
const syntheticPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const uploadInput = { submissionId: ids.submission, measureId: ids.measure, filename: "T02-fake.png", mimeType: "image/png", data: syntheticPng, fileSize: 999 };

function fixture(role: User["role"] = "ee", overrides: Partial<User> = {}): User {
  return {
    id: ids.user, openId: "T02-fake-user", name: "Pessoa Fictícia T02", fullName: null,
    jobTitle: null, email: "t02@example.invalid", loginMethod: "password", role,
    companyId: ids.company, passwordHash: "T02-fake-never-valid", mustChangePassword: 0,
    totpSecret: null, totpEnabled: 1, twoFactorGraceUntil: null, accountStatus: "active",
    sessionVersion: 0, passwordResetToken: null, passwordResetExpiry: null,
    createdAt: fixedDate, updatedAt: fixedDate, lastSignedIn: fixedDate, ...overrides,
  };
}
function caller(role: User["role"] = "ee", overrides: Partial<User> = {}) {
  return appRouter.createCaller({ user: fixture(role, overrides),
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  });
}
function submission(status = "draft", overrides: Record<string, unknown> = {}) {
  const row = { id: ids.submission, projectId: ids.project, companyId: ids.company, status, ...overrides };
  isolated.db.getSubmissionById.mockResolvedValue(row);
  return row;
}
function invoke(route: Route, role: User["role"] = "ee", reason?: string, overrides: Partial<User> = {}) {
  const real = caller(role, overrides);
  if (route === "upload") return real.files.upload({ ...uploadInput, ...(reason !== undefined ? { reason } : {}) });
  const input = { id: ids.evidence, ...(reason !== undefined ? { reason } : {}) };
  return route === "fileDelete" ? real.files.delete(input) : real.evidence.delete(input);
}
function assertNoWrites() {
  expect(isolated.sanitize).not.toHaveBeenCalled();
  expect(isolated.storagePut).not.toHaveBeenCalled();
  expect(isolated.safeInsert).not.toHaveBeenCalled();
  expect(isolated.businessRecords).toEqual([]);
  expect(isolated.db.getDb).not.toHaveBeenCalled();
  expect(isolated.securityInsert).not.toHaveBeenCalled();
  expect(isolated.securityAudit).not.toHaveBeenCalled();
}
async function denied(route: Route, role: User["role"], code: string, reason?: string, overrides: Partial<User> = {}) {
  await expect(invoke(route, role, reason, overrides)).rejects.toMatchObject({ code });
  assertNoWrites();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", isolated.blockedFetch);
  isolated.businessRecords.length = 0;
  submission();
  isolated.db.getProjectById.mockResolvedValue({ id: ids.project, enabledModules: null });
  isolated.db.getUserProjects.mockResolvedValue([{ projectId: ids.project, accessModules: null }]);
  isolated.db.getProjectsForCompany.mockResolvedValue([]);
  isolated.db.getMeasureById.mockResolvedValue({ id: ids.measure, responsible: "EE | RAP", catalogueScope: "weekly" });
  isolated.db.getResponseById.mockResolvedValue(Object.freeze({ id: ids.response, submissionId: ids.submission, measureId: ids.measure, status: "C", observations: "Observação fictícia a preservar" }));
  isolated.db.getFileById.mockResolvedValue(Object.freeze({ id: ids.evidence, responseId: ids.response, fileKey: "files/T02-original.pdf" }));
  isolated.db.getImageById.mockResolvedValue(Object.freeze({ id: ids.evidence, responseId: ids.response, fileKey: "evidence/T02-original.png" }));
  isolated.securityAudit.mockResolvedValue([{ affectedRows: 1 }]);
  isolated.securityInsert.mockReturnValue({ values: isolated.securityAudit });
  isolated.db.getDb.mockResolvedValue({ insert: isolated.securityInsert });
  isolated.sanitize.mockResolvedValue({ safe: true, threats: [], fileType: "T02-fake" });
  isolated.storagePut.mockResolvedValue({ key: effectiveKey, url: privateUrl });
  isolated.safeInsert.mockReset().mockImplementation(async input => {
    isolated.businessRecords.push(input);
    return { id: ids.evidence, responseId: ids.response };
  });
});
afterEach(() => {
  expect(isolated.blockedFetch).not.toHaveBeenCalled();
  expect(isolated.ai).not.toHaveBeenCalled();
  expect(isolated.storageDelete).not.toHaveBeenCalled();
  for (const key of ["upsertMeasureResponse", "addEvidenceFile", "addEvidenceImage", "deleteEvidenceFile", "deleteEvidenceImage", "insertAuditLog"] as const) {
    expect(isolated.db[key]).not.toHaveBeenCalled();
  }
  for (const unexpected of isolated.unexpectedDb.values()) expect(unexpected).not.toHaveBeenCalled();
});
afterAll(() => { vi.unstubAllGlobals(); });

describe("T02 — callers reais: bloqueio das três vias antes de efeitos", () => {
  for (const route of routes) {
    describe(route, () => {
      it.each(closedStates.flatMap(status => ["ee", "rap"].map(role => ({ status, role: role as User["role"] }))))("nega $role em $status", async ({ status, role }) => {
        submission(status);
        await denied(route, role, "BAD_REQUEST", "Motivo válido não amplia o papel");
        expect(isolated.db.getMeasureById).toHaveBeenCalledWith(ids.measure, ids.project, "weekly");
      });
      it.each(["deleted", "estado_desconhecido"].flatMap(status => roles.map(role => ({ status, role }))))("nega $role em $status mesmo com motivo válido", async ({ status, role }) => {
        submission(status);
        const code = ["admin", "dono_obra", "ee", "rap"].includes(role) ? "BAD_REQUEST" : "FORBIDDEN";
        await denied(route, role, code, "Motivo administrativo válido T02");
      });
      it.each(["draft", "rejected"].flatMap(status => ["raa", "observador", "pm", "user", "ee_partner"].map(role => ({ status, role: role as User["role"] }))))("nega papel $role em $status da própria empresa", async ({ status, role }) => {
        submission(status);
        await denied(route, role, "FORBIDDEN");
      });
      it.each([{ role: "ee" as const, responsible: "RAP" }, { role: "rap" as const, responsible: "EE" }])("nega $role na medida atribuída a $responsible", async ({ role, responsible }) => {
        isolated.db.getMeasureById.mockResolvedValue({ id: ids.measure, responsible });
        await denied(route, role, "FORBIDDEN");
        expect(isolated.db.getMeasureById).toHaveBeenCalledWith(ids.measure, ids.project, "weekly");
      });
      it("nega outra empresa, incluindo IDs válidos de ficheiro/imagem", async () => {
        submission("draft", { companyId: ids.company + 1 });
        await denied(route, "ee", "FORBIDDEN");
      });
      it("nega ficha de projeto não atribuído", async () => {
        submission("draft", { projectId: ids.project + 1 });
        isolated.db.getProjectById.mockResolvedValue({ id: ids.project + 1 });
        await denied(route, "ee", "FORBIDDEN");
        expect(isolated.db.getMeasureById).not.toHaveBeenCalled();
      });
      it.each(["ee", "admin", "dono_obra"] as const)("nega módulo ficha desativado mesmo para %s", async role => {
        isolated.db.getProjectById.mockResolvedValue({ id: ids.project, enabledModules: JSON.stringify(["dashboard"]) });
        await denied(route, role, "FORBIDDEN", "Motivo administrativo válido");
      });
      it.each(["ee", "admin", "dono_obra"] as const)("nega medida alheia/DCAPE para %s pelo lookup weekly", async role => {
        isolated.db.getMeasureById.mockImplementation(async (_id, projectId, scope) => {
          expect(projectId).toBe(ids.project);
          expect(scope).toBe("weekly");
          // O catálogo DB simulado não resolve este ID no projeto/âmbito weekly.
          return undefined;
        });
        await denied(route, role, "FORBIDDEN", "Motivo administrativo válido");
      });
      it.each(closedStates.flatMap(status => ["admin", "dono_obra"].flatMap(role => [undefined, "", "   ", "r".repeat(9), "r".repeat(501)].map(reason => ({ status, role: role as User["role"], reason })))))("nega correção $role/$status com motivo '$reason'", async ({ status, role, reason }) => {
        submission(status);
        await denied(route, role, "BAD_REQUEST", reason);
      });
    });
  }
  it.each(routes)("nega anónimo em %s sem consultar DB", async route => {
    const real = appRouter.createCaller({ user: null, req: { headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] });
    const result = route === "upload" ? real.files.upload(uploadInput) : route === "fileDelete" ? real.files.delete({ id: ids.evidence }) : real.evidence.delete({ id: ids.evidence });
    await expect(result).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(isolated.db.getSubmissionById).not.toHaveBeenCalled();
    assertNoWrites();
  });
});

describe("T02 — adições autorizadas e retirada sempre suspensa", () => {
  it.each(["draft", "rejected"].flatMap(status => ["ee", "rap", "admin", "dono_obra"].map(role => ({ status, role: role as User["role"] }))))("upload permitido para $role/$status usa a chave efetiva sem upsert", async ({ status, role }) => {
    submission(status);
    const result = await invoke("upload", role);
    expect(result).toEqual({ id: ids.evidence, url: privateUrl, fileKey: effectiveKey, filename: uploadInput.filename });
    expect(isolated.safeInsert).toHaveBeenCalledTimes(1);
    expect(isolated.businessRecords).toHaveLength(1);
    expect(isolated.safeInsert).toHaveBeenCalledWith({
      submissionId: ids.submission, measureId: ids.measure, expectedProjectId: ids.project,
      expectedCompanyId: ids.company, actor: { id: ids.user, name: "Pessoa Fictícia T02", role },
      reason: undefined, file: { fileKey: effectiveKey, url: privateUrl, filename: uploadInput.filename,
        mimeType: uploadInput.mimeType, fileSize: Buffer.from(uploadInput.data, "base64").length },
    });
    expect(isolated.storagePut).toHaveBeenCalledTimes(1);
    expect(isolated.sanitize.mock.invocationCallOrder[0]).toBeLessThan(isolated.storagePut.mock.invocationCallOrder[0]);
    expect(isolated.storagePut.mock.invocationCallOrder[0]).toBeLessThan(isolated.safeInsert.mock.invocationCallOrder[0]);
    expect(isolated.storagePut.mock.calls[0][0]).not.toBe(effectiveKey);
    expect(isolated.securityAudit.mock.calls[0][0]).toMatchObject({ action: "file_upload" });
  });
  for (const route of routes) {
    it.each(closedStates.flatMap(status => ["admin", "dono_obra"].flatMap(role => [10, 500].map(length => ({ status, role: role as User["role"], length })))))(`${route}: limites 10/500 aceites na política para $role/$status ($length)`, async ({ status, role, length }) => {
      submission(status);
      const reason = `  ${"r".repeat(length)}  `;
      if (route === "upload") {
        await expect(invoke(route, role, reason)).resolves.toMatchObject({ fileKey: effectiveKey });
        expect(isolated.safeInsert.mock.calls[0][0].reason).toBe(reason.trim());
      } else {
        await denied(route, role, "PRECONDITION_FAILED", reason);
      }
    });
  }
  for (const route of ["fileDelete", "imageDelete"] as const) {
    it.each(["draft", "rejected"].flatMap(status => ["ee", "rap", "admin", "dono_obra"].map(role => ({ status, role: role as User["role"] }))))(`${route}: retirada suspensa para $role/$status, original nunca apagado`, async ({ status, role }) => {
      submission(status);
      const original = route === "fileDelete" ? await isolated.db.getFileById() : await isolated.db.getImageById();
      const snapshot = { ...original };
      await denied(route, role, "PRECONDITION_FAILED");
      expect(original).toEqual(snapshot);
      expect(isolated.db.getMeasureById).toHaveBeenCalledWith(ids.measure, ids.project, "weekly");
    });
    it("não trata ausência de resposta como autorização de remoção", async () => {
      isolated.db.getResponseById.mockResolvedValue(undefined);
      await denied(route, "admin", "NOT_FOUND", "Motivo válido administrativo");
    });
  }
  it("não devolve sucesso quando a persistência pós-storage recusa; não apaga o objeto não associado", async () => {
    isolated.safeInsert.mockRejectedValueOnce(new Error("T02-falha-simulada-da-persistência"));
    await expect(invoke("upload")).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(isolated.storagePut).toHaveBeenCalledTimes(1);
    expect(isolated.safeInsert).toHaveBeenCalledTimes(1);
    expect(isolated.businessRecords).toEqual([]);
    expect(isolated.storageDelete).not.toHaveBeenCalled();
  });
  it("sanitização recusada pode gerar log de segurança, mas nunca storage/associação", async () => {
    isolated.sanitize.mockResolvedValue({ safe: false, threats: ["T02-ameaça-fictícia"], fileType: "T02" });
    await expect(invoke("upload")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(isolated.securityAudit.mock.calls[0][0]).toMatchObject({ action: "file_upload_blocked" });
    expect(isolated.storagePut).not.toHaveBeenCalled();
    expect(isolated.safeInsert).not.toHaveBeenCalled();
    expect(isolated.businessRecords).toEqual([]);
  });
  it("não confunde o fileSize enviado com o tamanho real dos bytes", async () => {
    await invoke("upload");
    expect(isolated.safeInsert.mock.calls[0][0].file.fileSize).toBe(Buffer.from(uploadInput.data, "base64").length);
    expect(isolated.safeInsert.mock.calls[0][0].file.fileSize).not.toBe(uploadInput.fileSize);
  });
});

describe("T02 — elegibilidade frontend pura (não é teste de browser)", () => {
  it.each(["draft", "rejected", ...closedStates, "deleted", "unknown"].flatMap(status => roles.flatMap(role => ["", " ", "r".repeat(9), "r".repeat(10), "r".repeat(500), "r".repeat(501)].map(reason => ({ status, role, reason })))))("UI e política servidor concordam para $role/$status/$reason", ({ role, status, reason }) => {
    let serverAllowed = true;
    try { assertWeeklyEvidenceEditable(role, status, reason); } catch { serverAllowed = false; }
    expect(canEditWeeklyEvidence(role, status, reason)).toBe(serverAllowed);
  });
  it.each([{ role: undefined, status: "draft" }, { role: "admin", status: undefined }, { role: "futuro", status: "draft" }])("dados incompletos/papel desconhecido falham fechado: $role/$status", ({ role, status }) => {
    expect(canEditWeeklyEvidence(role, status, "Motivo válido")).toBe(false);
  });
  it.each(["pt", "en"] as const)("disponibiliza motivo, estado fechado e aviso de preservação em %s", language => {
    for (const key of ["correction", "reason", "closed", "retained", "uploadError"] as const) expect(weeklyEvidenceCopy[language][key].length).toBeGreaterThan(10);
    expect(weeklyEvidenceCopy[language].reason).toContain("10–500");
    expect(weeklyEvidenceCopy[language].retained).toContain("IT/DBA");
  });
});

describe("T02 — complemento de inspeção do fonte, não substitui callers/BD/browser", () => {
  const source = readFileSync(new URL("../client/src/pages/WeeklyForm.tsx", import.meta.url), "utf8");
  it("onSuccess do hook invalida apenas leituras; não chama save/upsert nem endpoint legado", () => {
    const hook = source.slice(source.indexOf("const uploadFileMutation ="), source.indexOf("const submissionQuery ="));
    expect(hook).toContain("trpc.files.upload.useMutation");
    expect(hook).toContain("utils.files.getBySubmission.invalidate");
    expect(hook).toContain("utils.responses.getBySubmission.invalidate");
    expect(hook).not.toContain("saveMutation");
    expect(hook).not.toContain("upsert");
    expect(source).not.toContain("/api/upload/evidence");
    expect(source).not.toContain("trpc.files.delete");
    expect(source).not.toContain("trpc.evidence.delete");
  });
  it.each([{ start: "const handleImageUpload =", end: "const subStatus =", indicator: "setUploadingMeasure(null)" }, { start: "const handleFileUpload =", end: "if (!user?.companyId", indicator: "setUploadingFileMeasure(null)" }])("handler $start usa sequência await e finally", ({ start, end, indicator }) => {
    const handler = source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
    expect(handler).toContain("for (const file of Array.from(files))");
    expect(handler).toContain("await readEvidenceFileBase64(file)");
    expect(handler).toContain("await uploadFileMutation.mutateAsync");
    expect(handler).toContain("reason: evidenceReason.trim() || undefined");
    expect(handler).toContain("finally");
    expect(handler).toContain(indicator);
    expect(handler).not.toContain("fetch(");
  });
  it("controlos usam a política de evidência e motivo; imagens antigas e novas mantêm leitura por URL", () => {
    expect(source).toContain("canEditWeeklyEvidence(user?.role, subStatus, evidenceReason)");
    expect(source).toContain("{canCorrectEvidence && (");
    expect(source).toContain('id="weekly-evidence-reason" value={evidenceReason} maxLength={500}');
    expect(source).toContain("{canEditEvidence && (");
    expect(source).toContain("trpc.evidence.getBySubmission.useQuery");
    expect(source).toContain("trpc.files.getBySubmission.useQuery");
    expect(source).toContain("<img src={img.url}");
    expect(source).toContain("<img src={f.url}");
  });
  it("storage devolve caminho privado same-origin e candidatos mensal/LEED já leem ambas as fontes", () => {
    const storage = readFileSync(new URL("./storage.ts", import.meta.url), "utf8");
    expect(storage).toContain("url: `/api/storage/object/${key}`");
    for (const path of ["./monthly-inspection-data.ts", "./leed-site-reports-data.ts"]) {
      const consumer = readFileSync(new URL(path, import.meta.url), "utf8");
      expect(consumer).toContain('fromSource(evidenceImages, "image")');
      expect(consumer).toContain('fromSource(evidenceFiles, "file")');
    }
  });
  it("rota HTTP legada continua 410, sem storage nem DB", () => {
    const post = vi.fn();
    registerUploadRoutes({ post } as unknown as Parameters<typeof registerUploadRoutes>[0]);
    expect(post).toHaveBeenCalledWith("/api/upload/evidence", expect.any(Function));
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    post.mock.calls[0][1]({}, { status });
    expect(status).toHaveBeenCalledWith(410);
    expect(json).toHaveBeenCalledTimes(1);
    assertNoWrites();
  });
});
