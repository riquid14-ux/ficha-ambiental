import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { TRPCError } from "@trpc/server";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import type { User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { emptySin01State, type Sin01Evidence, type Sin01Generator } from "../shared/sin01-certifications";
vi.mock("./db", () => ({ getDb: vi.fn(), getProjectById: vi.fn(), getUserProjects: vi.fn(), getProjectsForCompany: vi.fn() }));
vi.mock("./storage", () => ({ storagePut: vi.fn() }));
import * as db from "./db";
import { storagePut } from "./storage";
import { canReadSin01Certifications, canWriteSin01Certifications, readSin01Workspace, saveSin01Workspace, validateSin01State } from "./sin01-certifications-data";
import { createSin01CertificationsRouter, prepareSin01EvidenceUpload, sin01EvidenceFilename } from "./sin01-certifications-router";
import { authorizeStorageRead, isPublicBrandingKey } from "./storage-authorization";

const dialect = new MySqlDialect();
const project = { id: 12, code: "SIN01", active: 1, enabledModules: '["operacao"]' };
const scope = { projectId: 12, year: 2026 };
const actor = { id: 9, role: "admin", accountStatus: "active", name: "Admin", fullName: "Audit Actor", totpEnabled: 1, mustChangePassword: 0 } as User;
const proof: Sin01Evidence = { id: "evidence-1", title: "HVO proof", filename: "proof.pdf", mimeType: "application/pdf", fileKey: "sin01-certifications/12/2026/server-proof.pdf", createdAt: 1790000000000, createdBy: 9 };
const generator: Sin01Generator = { id: "generator-1", name: "G1", model: "", electricKw: null, thermalKw: null, efficiency: null, exclusivelyBiomass: false, lastReadingDate: "", testHours: null, emergencyHours: null, remainingTests: null, testDurationHours: null, litresPerHour: null, pessimisticEmergencyHours: null, note: "" };
function initialRow(state = emptySin01State(), revision = 1, year = 2026) {
  return { id: 71, projectId: 12, year, stateJson: JSON.stringify(state), revision, createdAt: 1790000000000, createdBy: 9, updatedAt: 1790000000000, updatedBy: 9, updatedByName: "Original Actor" };
}
/** Bounded fake of Drizzle with transaction serialization + rollback. SQL assertions
 * verify real predicates/locks; no production database or public files are used. */
function mockDatabase(options: { row?: any; project?: any; failAudit?: boolean; zeroAffected?: boolean; storageRows?: any[] } = {}) {
  let rows: any[] = options.row ? [structuredClone(options.row)] : [];
  const queries: { table: string; sql: string; params: unknown[]; locked: boolean }[] = [];
  const inserts: { table: string; values: any }[] = [];
  const updates: any[] = [];
  let tail: Promise<unknown> = Promise.resolve();
  const currentProject = options.project === undefined ? project : options.project;
  const database: any = {
    select: () => {
      let table = "", predicate: any, locked = false;
      const query: any = {
        from: (value: any) => { table = getTableName(value); return query; },
        where: (value: any) => { predicate = value; return query; },
        limit: () => query,
        for: (mode: string) => { locked = mode === "update"; return query; },
        then: (resolve: any, reject: any) => {
          const parsed = predicate ? dialect.sqlToQuery(predicate) : { sql: "", params: [] };
          queries.push({ table, ...parsed, locked });
          const output = table === "projects" ? currentProject ? [currentProject] : []
            : table === "sin01_certification_workspaces" ? rows.filter(row => row.projectId === parsed.params[0] && row.year === parsed.params[1]) : [];
          return Promise.resolve(structuredClone(output)).then(resolve, reject);
        },
      };
      return query;
    },
    insert: (value: any) => ({ values: async (values: any) => {
      const table = getTableName(value);
      if (table === "audit_log" && options.failAudit) throw new Error("Audit failed");
      inserts.push({ table, values: structuredClone(values) });
      if (table === "sin01_certification_workspaces") rows.push({ id: 71, ...values });
      return [{ insertId: 71, affectedRows: 1 }];
    } }),
    update: (value: any) => ({ set: (patch: any) => ({ where: async (predicate: any) => {
      const parsed = dialect.sqlToQuery(predicate);
      updates.push({ table: getTableName(value), patch, ...parsed });
      const row = rows.find(row => row.projectId === parsed.params[0] && row.year === parsed.params[1] && row.revision === parsed.params[2]);
      if (!row || options.zeroAffected) return [{ affectedRows: 0 }];
      Object.assign(row, patch);
      return [{ affectedRows: 1 }];
    } }) }),
    execute: vi.fn(async () => [options.storageRows ?? []]),
    transaction: (callback: any) => {
      const result = tail.then(async () => {
        const snapshot = structuredClone(rows), insertionCount = inserts.length;
        try { return await callback(database); }
        catch (error) { rows = snapshot; inserts.splice(insertionCount); throw error; }
      });
      tail = result.catch(() => undefined);
      return result;
    },
  };
  vi.mocked(db.getDb).mockResolvedValue(database);
  vi.mocked(db.getProjectById).mockResolvedValue(currentProject as any);
  vi.mocked(db.getUserProjects).mockResolvedValue([]);
  vi.mocked(db.getProjectsForCompany).mockResolvedValue([]);
  return { database, queries, inserts, updates, rows: () => rows };
}
function caller(role = "admin", flags: { moduleDenied?: boolean; viewDenied?: boolean; manageDenied?: boolean; missing?: boolean; code?: string; assigned?: boolean } = {}) {
  const access = {
    assertProjectAccess: vi.fn(async (_user: User, projectId: number) => {
      if (flags.missing) throw new TRPCError({ code: "NOT_FOUND" });
      if (flags.assigned === false) throw new TRPCError({ code: "FORBIDDEN" });
      return { ...project, id: projectId, code: flags.code ?? project.code };
    }),
    assertProjectModuleAccess: vi.fn(async () => { if (flags.moduleDenied) throw new TRPCError({ code: "FORBIDDEN" }); }),
    assertDocumentView: vi.fn(async () => { if (flags.viewDenied) throw new TRPCError({ code: "FORBIDDEN" }); }),
    assertDocumentManage: vi.fn(async () => { if (flags.manageDenied) throw new TRPCError({ code: "FORBIDDEN" }); }),
    logFileUpload: vi.fn(async () => undefined),
  };
  const user = { ...actor, role } as User;
  const rpc = createSin01CertificationsRouter(access).createCaller({ user, req: { headers: {}, protocol: "https" }, res: {} } as TrpcContext);
  return { rpc, access, user };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(storagePut).mockImplementation(async key => ({ key: `${key.replace(/\.[^.]+$/, "")}_server.png`, url: `/api/storage/object/${key}` }));
});

describe("SIN01 backend RBAC and scope", () => {
  it("uses the existing RAA read alias, denies EE/EEP/observers and PM without manage grant", async () => {
    for (const role of ["admin", "dono_obra", "pm", "raa"]) expect(canReadSin01Certifications(role)).toBe(true);
    for (const role of ["ee", "ee_partner", "observador", "user", "rap", "readonly"]) {
      expect(canReadSin01Certifications(role)).toBe(false);
      const mock = mockDatabase();
      await expect(caller(role).rpc.workspace(scope)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mock.queries).toHaveLength(0);
    }
    expect(canWriteSin01Certifications("pm")).toBe(false);
    expect(canWriteSin01Certifications("pm", true)).toBe(true);
    expect(canWriteSin01Certifications("raa", true)).toBe(false);
  });
  it("reads an empty year without INSERT or numeric mock values", async () => {
    const mock = mockDatabase();
    const { rpc, access } = caller();
    const result = await rpc.workspace(scope);
    expect(result).toMatchObject({ ...scope, projectCode: "SIN01", revision: 0, canEdit: true, updatedAt: null });
    expect(result.state.months.every(month => month.totalKwh === null && month.itKwh === null)).toBe(true);
    expect(Object.values(result.state.leedScores).every(value => value === null)).toBe(true);
    expect(mock.inserts).toHaveLength(0);
    expect(access.assertProjectModuleAccess).toHaveBeenCalledWith(actor, 12, "operacao");
    expect(access.assertDocumentView).toHaveBeenCalledWith(actor, 12);
  });
  it("requires assigned project, exact SIN01 code and operation + document permission", async () => {
    for (const flags of [{ missing: true }, { assigned: false }, { code: "SIN02" }, { code: "sin01" }, { code: " SIN01" }, { moduleDenied: true }, { viewDenied: true }]) {
      const mock = mockDatabase();
      await expect(caller("pm", flags).rpc.workspace(scope)).rejects.toMatchObject({ code: flags.missing ? "NOT_FOUND" : "FORBIDDEN" });
      expect(mock.queries).toHaveLength(0);
    }
  });
  it("PM may read with canEdit false but cannot save/upload without document manage", async () => {
    const mock = mockDatabase();
    const { rpc } = caller("pm", { manageDenied: true });
    expect((await rpc.workspace(scope)).canEdit).toBe(false);
    await expect(rpc.save({ ...scope, expectedRevision: 0, state: emptySin01State() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(rpc.uploadEvidence({ ...scope, expectedRevision: 0, title: "proof", filename: "proof.png", mimeType: "image/png", fileBase64: "YWJj" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.inserts).toHaveLength(0);
    expect(storagePut).not.toHaveBeenCalled();
    expect((await caller("raa").rpc.workspace(scope)).canEdit).toBe(false);
    await expect(caller("raa").rpc.save({ ...scope, expectedRevision: 0, state: emptySin01State() })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("PM with explicit manage permission writes and attributes audit to the authenticated actor", async () => {
    const mock = mockDatabase();
    const { rpc, access } = caller("pm");
    const result = await rpc.save({ ...scope, expectedRevision: 0, state: emptySin01State() });
    expect(result.revision).toBe(1);
    expect(access.assertDocumentManage).toHaveBeenCalled();
    expect(mock.inserts.find(row => row.table === "audit_log")?.values).toMatchObject({ userId: 9, userName: "Audit Actor" });
  });
  it("rejects unknown projects even at the data layer and strict typed bounds", async () => {
    const mock = mockDatabase({ project: null });
    await expect(readSin01Workspace(scope, true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(saveSin01Workspace({ ...scope, expectedRevision: 0, state: emptySin01State() }, actor)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mock.inserts).toHaveLength(0);
    for (const input of [{ projectId: -1, year: 2026 }, { projectId: 1.2, year: 2026 }, { projectId: 12, year: 1999 }, { projectId: 12, year: 2101 }, { ...scope, actorId: 55 }])
      await expect(caller().rpc.workspace(input as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().rpc.save({ ...scope, expectedRevision: -1, state: emptySin01State() })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("SIN01 state integrity", () => {
  const validate = (state: unknown, evidence: Sin01Evidence[] = [], allowed = true) => validateSin01State(state, 2026, evidence, allowed);
  it("rejects unknown fields, duplicate months/checks/generators/lots and unknown checklist IDs", () => {
    expect(() => validate({ ...emptySin01State(), actorId: 88 })).toThrow();
    let state = emptySin01State(); state.months[1].month = 1; expect(() => validate(state)).toThrow();
    state = emptySin01State(); state.checks[1].id = state.checks[0].id; expect(() => validate(state)).toThrow();
    state = emptySin01State(); state.checks[1].id = "unknown"; expect(() => validate(state)).toThrow();
    state = emptySin01State(); state.generators = [generator, generator]; expect(() => validate(state)).toThrow();
    state = emptySin01State(); state.generators = [generator]; state.fuelBatches = [{ id: "b", generatorId: "generator-1", date: "2026-01-01", fuel: "diesel", litres: 1, factorKgCo2PerLitre: null, zeroRatedConfirmed: false, proofEvidenceId: "", note: "" }];
    state.fuelBatches.push(state.fuelBatches[0]); expect(() => validate(state)).toThrow();
  });
  it("rejects cross-year/impossible batch dates and dangling generator/evidence references", () => {
    const state = emptySin01State(); state.generators = [generator];
    const batch = { id: "batch-1", generatorId: "generator-1", date: "2026-01-01", fuel: "diesel" as const, litres: 1, factorKgCo2PerLitre: null, zeroRatedConfirmed: false, proofEvidenceId: "", note: "" };
    for (const patch of [{ date: "2025-12-31" }, { date: "2026-02-30" }, { generatorId: "missing" }, { proofEvidenceId: "unknown" }]) {
      state.fuelBatches = [{ ...batch, ...patch }]; expect(() => validate(state)).toThrow();
    }
    state.fuelBatches = []; state.checks[0].evidenceIds = ["unknown"]; expect(() => validate(state)).toThrow();
    state.checks[0].evidenceIds = []; state.installation.officialCertificateEvidenceId = "unknown"; expect(() => validate(state)).toThrow();
  });
  it("requires genuine attached proof and human manage permission for validated checks and HVO factor zero", () => {
    const state = emptySin01State(); state.generators = [generator]; state.evidence = [proof];
    state.fuelBatches = [{ id: "batch-1", generatorId: "generator-1", date: "2026-01-01", fuel: "hvo", litres: 100, factorKgCo2PerLitre: null, zeroRatedConfirmed: true, proofEvidenceId: proof.id, note: "" }];
    state.checks[0].status = "validated"; state.checks[0].evidenceIds = [proof.id];
    expect(() => validate(state, [proof], true)).not.toThrow();
    expect(() => validate(state, [proof], false)).toThrow();
    state.checks[0].evidenceIds = []; expect(() => validate(state, [proof])).toThrow();
    state.checks[0].status = "todo"; state.fuelBatches[0].proofEvidenceId = ""; expect(() => validate(state, [proof])).toThrow();
    state.fuelBatches[0].proofEvidenceId = proof.id; state.fuelBatches[0].fuel = "diesel"; expect(() => validate(state, [proof])).toThrow();
  });
  it("never accepts forged or reassigned uploaded evidence metadata from save", () => {
    const state = emptySin01State(); state.evidence = [proof];
    for (const patch of [{ id: "foreign" }, { fileKey: "sin01-certifications/99/2025/foreign.pdf" }, { filename: "new.pdf" }, { title: "changed" }, { mimeType: "text/html" }, { createdBy: 55 }, { createdAt: 1 }]) {
      state.evidence = [{ ...proof, ...patch }]; expect(() => validate(state, [proof])).toThrow();
    }
    state.evidence = []; expect(() => validate(state, [proof])).toThrow();
    state.evidence = [proof]; expect(() => validate(state, [])).toThrow();
    expect(validate(state, [proof]).evidence).toEqual([proof]);
  });
  it("caps annual JSON at 2 MB and rejects negative/NaN/non-finite/extreme numeric values", () => {
    const state = emptySin01State();
    for (const value of [-1, NaN, Infinity, 1e300]) { state.months[0].totalKwh = value; expect(() => validate(state)).toThrow(); }
    state.months[0].totalKwh = null;
    state.generators = [generator];
    state.fuelBatches = Array.from({ length: 1000 }, (_, i) => ({ id: `batch-${i}`, generatorId: generator.id, date: "2026-01-01", fuel: "diesel", litres: 0, factorKgCo2PerLitre: null, zeroRatedConfirmed: false, proofEvidenceId: "", note: "x".repeat(2000) }));
    expect(() => validate(state)).toThrow(expect.objectContaining({ code: "PAYLOAD_TOO_LARGE" }));
  });
});

describe("SIN01 optimistic revisions and audit transaction", () => {
  it("locks parent and year, updates with revision CAS and records authenticated hashes", async () => {
    const mock = mockDatabase({ row: initialRow() });
    const state = emptySin01State(); state.months[0].totalKwh = 12;
    const result = await saveSin01Workspace({ ...scope, expectedRevision: 1, state }, actor);
    expect(result.revision).toBe(2); expect(result.updatedBy).toBe("Audit Actor");
    expect(result).not.toHaveProperty("expectedRevision");
    expect(mock.queries.filter(q => q.locked).map(q => q.table)).toEqual(["projects", "sin01_certification_workspaces"]);
    expect(mock.updates[0].params).toEqual([12, 2026, 1]);
    const audit = mock.inserts.find(i => i.table === "audit_log")!.values;
    expect(audit.userId).toBe(actor.id); expect(audit.action).toBe("sin01_certifications_saved");
    expect(JSON.parse(audit.oldValue).revision).toBe(1);
    expect(JSON.parse(audit.newValue)).toMatchObject({ projectId: 12, year: 2026, revision: 2, changedSections: ["months"] });
    expect(JSON.parse(audit.newValue).sha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it("does not modify or audit stale revisions", async () => {
    const mock = mockDatabase({ row: initialRow() });
    await expect(saveSin01Workspace({ ...scope, expectedRevision: 0, state: emptySin01State() }, actor)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mock.updates).toHaveLength(0); expect(mock.inserts).toHaveLength(0);
  });
  it.each([false, true])("two concurrent saves have exactly one winner (existing=%s)", async existing => {
    const mock = mockDatabase({ row: existing ? initialRow() : undefined });
    const input = { ...scope, expectedRevision: existing ? 1 : 0, state: emptySin01State() };
    const output = await Promise.allSettled([saveSin01Workspace(input, actor), saveSin01Workspace(input, actor)]);
    expect(output.filter(o => o.status === "fulfilled")).toHaveLength(1);
    expect((output.find(o => o.status === "rejected") as PromiseRejectedResult).reason.code).toBe("CONFLICT");
    expect(mock.rows()).toHaveLength(1);
    expect(mock.inserts.filter(i => i.table === "audit_log")).toHaveLength(1);
  });
  it("rolls back when audit fails and rejects zero-row CAS updates", async () => {
    const mock = mockDatabase({ row: initialRow(), failAudit: true });
    await expect(saveSin01Workspace({ ...scope, expectedRevision: 1, state: emptySin01State() }, actor)).rejects.toThrow("Audit failed");
    expect(mock.rows()[0].revision).toBe(1);
    const zero = mockDatabase({ row: initialRow(), zeroAffected: true });
    await expect(saveSin01Workspace({ ...scope, expectedRevision: 1, state: emptySin01State() }, actor)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(zero.inserts).toHaveLength(0);
  });
  it("scopes every workspace read to the selected project and year", async () => {
    const mock = mockDatabase({ row: initialRow(emptySin01State(), 8, 2025) });
    const result = await readSin01Workspace(scope, false);
    expect(result.revision).toBe(0);
    expect(mock.queries.find(q => q.table === "sin01_certification_workspaces")?.params).toEqual([12, 2026]);
    expect(mock.inserts).toHaveLength(0);
  });
});

async function png() { return sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).png().toBuffer(); }
const uploadInput = (bytes: Buffer) => ({ ...scope, expectedRevision: 0, title: "Proof", filename: "fatura.png", mimeType: "image/png" as const, fileBase64: bytes.toString("base64") });
describe("SIN01 evidence upload security", () => {
  it("validates actual image format and strips appended content", async () => {
    const bytes = await png();
    const safe = await prepareSin01EvidenceUpload(Buffer.concat([bytes, Buffer.from("injected payload")]).toString("base64"), "image/png");
    expect(safe.includes(Buffer.from("injected payload"))).toBe(false);
    expect((await sharp(safe).metadata()).format).toBe("png");
    await expect(prepareSin01EvidenceUpload(bytes.toString("base64"), "image/jpeg")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(prepareSin01EvidenceUpload("!!!!", "image/png")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(prepareSin01EvidenceUpload(Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64"), "image/png")).rejects.toThrow();
    expect(sin01EvidenceFilename("../../unsafe.html", "application/pdf")).toBe("unsafe.pdf");
  });
  it("accepts real JPEG and WebP images and rejects oversized dimensions", async () => {
    const bytes = await png();
    for (const [mime, format] of [["image/jpeg", "jpeg"], ["image/webp", "webp"]] as const) {
      const encoded = await sharp(bytes).toFormat(format).toBuffer();
      const safe = await prepareSin01EvidenceUpload(encoded.toString("base64"), mime);
      expect((await sharp(safe).metadata()).format).toBe(format);
    }
    const wide = await sharp({ create: { width: 12001, height: 1, channels: 3, background: "white" } }).png().toBuffer();
    await expect(prepareSin01EvidenceUpload(wide.toString("base64"), "image/png")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("accepts actual PDF and rejects fake or escaped active PDF names", async () => {
    const bytes = await new Promise<Buffer>(resolve => {
      const document = new PDFDocument(); const chunks: Buffer[] = [];
      document.on("data", c => chunks.push(c)); document.on("end", () => resolve(Buffer.concat(chunks))); document.text("SIN01 evidence"); document.end();
    });
    expect(await prepareSin01EvidenceUpload(bytes.toString("base64"), "application/pdf")).toEqual(bytes);
    await expect(prepareSin01EvidenceUpload(Buffer.from("%PDF-1.7 fake %%EOF").toString("base64"), "application/pdf")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const active = Buffer.from("%PDF-1.7 /J#53(test) %%EOF");
    await expect(prepareSin01EvidenceUpload(active.toString("base64"), "application/pdf")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("creates only server-owned private evidence and atomically advances revision", async () => {
    const mock = mockDatabase();
    const { rpc, access } = caller();
    const result = await rpc.uploadEvidence(uploadInput(await png()));
    expect(storagePut).toHaveBeenCalledWith(expect.stringMatching(/^sin01-certifications\/12\/2026\/[a-f0-9-]+-fatura\.png$/), expect.any(Buffer), "image/png");
    expect(result.revision).toBe(1);
    expect(result.state.evidence).toHaveLength(1);
    expect(result.state.evidence[0]).toMatchObject({ createdBy: actor.id, title: "Proof", filename: "fatura.png" });
    expect(result.state.evidence[0].createdAt).toBeGreaterThan(0);
    expect(isPublicBrandingKey(result.state.evidence[0].fileKey)).toBe(false);
    expect(access.logFileUpload).toHaveBeenCalledWith(9, "fatura.png", "image/png", true, [], "sin01-certifications");
    expect(mock.inserts.find(i => i.table === "audit_log")?.values.action).toBe("sin01_certifications_evidence_uploaded");
  });
  it("blocks stale uploads before storage and logs rejected file content", async () => {
    mockDatabase({ row: initialRow() });
    await expect(caller().rpc.uploadEvidence(uploadInput(await png()))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(storagePut).not.toHaveBeenCalled();
    mockDatabase(); const { rpc, access } = caller();
    await expect(rpc.uploadEvidence(uploadInput(Buffer.from("not an image")))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(access.logFileUpload).toHaveBeenCalledWith(9, "fatura.png", "image/png", false, expect.any(Array), "sin01-certifications");
    expect(storagePut).not.toHaveBeenCalled();
  });
  it("rechecks revision after storage and never persists evidence from a lost upload race", async () => {
    const mock = mockDatabase();
    vi.mocked(storagePut).mockImplementationOnce(async key => {
      await saveSin01Workspace({ ...scope, expectedRevision: 0, state: emptySin01State() }, actor);
      return { key, url: `/api/storage/object/${key}` };
    });
    await expect(caller().rpc.uploadEvidence(uploadInput(await png()))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mock.rows()[0].revision).toBe(1);
    expect(JSON.parse(mock.rows()[0].stateJson).evidence).toEqual([]);
    expect(mock.inserts.filter(i => i.table === "audit_log")).toHaveLength(1);
  });
  it("rejects arbitrary file keys or actor metadata in upload/save input", async () => {
    mockDatabase();
    const input = uploadInput(await png());
    for (const patch of [{ fileKey: proof.fileKey }, { createdBy: 99 }, { createdAt: 1 }, { mimeType: "text/html" }])
      await expect(caller().rpc.uploadEvidence({ ...input, ...patch } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().rpc.save({ ...scope, expectedRevision: 0, state: emptySin01State(), actorId: 99 } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(storagePut).not.toHaveBeenCalled();
  });
});

describe("SIN01 exact private storage authorization", () => {
  it("requires an exact persisted key and denies dangling, malformed, cross-year and EE/EEP requests", async () => {
    const mock = mockDatabase({ storageRows: [{ projectId: 12, year: 2026 }] });
    expect(await authorizeStorageRead(actor, proof.fileKey)).toBe(true);
    const call = mock.database.execute.mock.calls[0][0];
    const sql = dialect.sqlToQuery(call);
    expect(sql.sql).toContain("JSON_CONTAINS"); expect(sql.params).toEqual([12, 2026, proof.fileKey]);
    for (const key of ["sin01-certifications/12/2026/../proof.pdf", "sin01-certifications/12/2026/folder/proof.pdf", "sin01-certifications/12/2026/proof.svg"]) expect(await authorizeStorageRead(actor, key)).toBe(false);
    for (const role of ["ee", "ee_partner", "observador", "rap"]) expect(await authorizeStorageRead({ ...actor, role } as User, proof.fileKey)).toBe(false);
    expect(await authorizeStorageRead(actor, proof.fileKey.replace("2026", "2025"))).toBe(false);
    mockDatabase({ storageRows: [] }); expect(await authorizeStorageRead(actor, proof.fileKey)).toBe(false);
  });
  it("requires PM assignment + operation/document modules and RAA project membership", async () => {
    mockDatabase({ storageRows: [{ projectId: 12, year: 2026 }] });
    const pm = { ...actor, role: "pm" } as User;
    expect(await authorizeStorageRead(pm, proof.fileKey)).toBe(false);
    vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId: 12, accessModules: '["operacao"]' }] as any);
    expect(await authorizeStorageRead(pm, proof.fileKey)).toBe(false);
    vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId: 12, accessModules: '["documentacao"]' }] as any);
    expect(await authorizeStorageRead(pm, proof.fileKey)).toBe(false);
    vi.mocked(db.getUserProjects).mockResolvedValue([{ projectId: 12, accessModules: '["documentacao","operacao"]' }] as any);
    expect(await authorizeStorageRead(pm, proof.fileKey)).toBe(true);
    vi.mocked(db.getUserProjects).mockResolvedValue([]);
    const raa = { ...actor, role: "raa", companyId: 5 } as User;
    expect(await authorizeStorageRead(raa, proof.fileKey)).toBe(false);
    vi.mocked(db.getProjectsForCompany).mockResolvedValue([{ projectId: 12 }] as any);
    expect(await authorizeStorageRead(raa, proof.fileKey)).toBe(true);
  });
  it("denies inactive/ambiguous projects and accounts before exact-key lookup", async () => {
    mockDatabase({ storageRows: [{ projectId: 12, year: 2026 }] });
    expect(await authorizeStorageRead({ ...actor, accountStatus: "suspended" }, proof.fileKey)).toBe(false);
    expect(await authorizeStorageRead({ ...actor, mustChangePassword: 1 }, proof.fileKey)).toBe(false);
    mockDatabase({ project: { ...project, code: "sin01" }, storageRows: [{ projectId: 12, year: 2026 }] });
    expect(await authorizeStorageRead(actor, proof.fileKey)).toBe(false);
    mockDatabase({ project: { ...project, enabledModules: '["ficha"]' }, storageRows: [{ projectId: 12, year: 2026 }] });
    expect(await authorizeStorageRead(actor, proof.fileKey)).toBe(false);
    mockDatabase({ storageRows: [{ projectId: 12, year: 2026 }, { projectId: 12, year: 2026 }] });
    expect(await authorizeStorageRead(actor, proof.fileKey)).toBe(false);
  });
});
