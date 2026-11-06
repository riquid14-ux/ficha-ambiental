import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auditLog, projects, sin01CertificationWorkspaces as workspaces, type User, type Sin01CertificationWorkspaceRow } from "../drizzle/schema";
import { emptySin01State, sin01ChecklistIds, sin01StateSchema, type Sin01Evidence, type Sin01State, type Sin01Workspace } from "../shared/sin01-certifications";
import { getDb } from "./db";

export const SIN01_MAX_STATE_BYTES = 2 * 1024 * 1024;
export const sin01ScopeSchema = z.object({ projectId: z.number().int().positive().max(2147483647), year: z.number().int().min(2000).max(2100) }).strict();
export const sin01WriteScopeSchema = sin01ScopeSchema.extend({ expectedRevision: z.number().int().min(0).max(2147483646) });
export const sin01SaveSchema = sin01WriteScopeSchema.extend({ state: sin01StateSchema });
export type Sin01Scope = z.infer<typeof sin01ScopeSchema>;
export type Sin01WriteScope = z.infer<typeof sin01WriteScopeSchema>;
export type Sin01SaveInput = z.infer<typeof sin01SaveSchema>;
const bad = (message: string): never => { throw new TRPCError({ code: "BAD_REQUEST", message }); };
export const sin01RevisionConflict = () => new TRPCError({ code: "CONFLICT", message: "Os dados SIN01 foram alterados. Atualize o ano antes de guardar." });
export function canReadSin01Certifications(role: string) { return ["admin", "dono_obra", "pm", "raa"].includes(role); }
export function canWriteSin01Certifications(role: string, documentManage = false) { return ["admin", "dono_obra"].includes(role) || (role === "pm" && documentManage); }
export function assertSin01Actor(actor: User, write = false, documentManage = false) {
  if (!Number.isSafeInteger(actor.id) || actor.id < 1 || actor.accountStatus !== "active" || !canReadSin01Certifications(actor.role) || (write && !canWriteSin01Certifications(actor.role, documentManage)))
    throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão para as certificações SIN01." });
}
function unique(ids: string[], label: string) {
  if (new Set(ids).size !== ids.length || ids.some(id => !id.trim())) bad(`Identificadores duplicados ou inválidos: ${label}.`);
}
function validDate(value: string, label: string, year?: number) {
  if (!value) return;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || (year !== undefined && date.getUTCFullYear() !== year)) bad(`Data inválida ou fora do ano: ${label}.`);
}
function evidenceEqual(a: Sin01Evidence, b: Sin01Evidence) {
  return a.id === b.id && a.title === b.title && a.fileKey === b.fileKey && a.filename === b.filename && a.mimeType === b.mimeType && a.createdAt === b.createdAt && a.createdBy === b.createdBy;
}
/** Client snapshots can reference server-owned evidence, never mint, mutate or reassign it. */
export function validateSin01State(input: unknown, year: number, uploadedEvidence: Sin01Evidence[], mayValidate: boolean): Sin01State {
  const parsed = sin01StateSchema.safeParse(input);
  if (!parsed.success) bad("Estado SIN01 inválido; confirme os campos e limites.");
  const state = parsed.data!;
  if (Buffer.byteLength(JSON.stringify(state), "utf8") > SIN01_MAX_STATE_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "O estado anual SIN01 excede 2 MB." });
  // JSON supports very large finite doubles; reject unreasonable/unsafe magnitudes.
  const bound = (value: unknown): void => {
    if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > 1e15)) bad("Valor numérico fora dos limites seguros.");
    else if (Array.isArray(value)) value.forEach(bound);
    else if (value && typeof value === "object") Object.values(value).forEach(bound);
  };
  bound(state);
  unique(state.generators.map(g => g.id), "geradores");
  unique(state.fuelBatches.map(b => b.id), "lotes");
  unique(state.checks.map(c => c.id), "checklist");
  unique(state.evidence.map(e => e.id), "evidências");
  if (state.checks.length !== sin01ChecklistIds.length || state.checks.some(check => !(sin01ChecklistIds as readonly string[]).includes(check.id))) bad("A checklist deve usar exatamente os requisitos SIN01 conhecidos.");
  if (state.evidence.length !== uploadedEvidence.length) bad("As evidências anexadas só podem ser criadas pelo upload autorizado.");
  const evidence = new Map(uploadedEvidence.map(item => [item.id, item]));
  for (const item of state.evidence) {
    const own = evidence.get(item.id);
    if (!own || !evidenceEqual(item, own)) bad("Referência ou metadados de evidência não autorizados.");
  }
  const proof = (id: string) => Boolean(id && evidence.get(id)?.fileKey);
  const generators = new Set(state.generators.map(g => g.id));
  for (const check of state.checks) {
    unique(check.evidenceIds, `anexos de ${check.id}`);
    validDate(check.dueDate, check.id);
    if (check.evidenceIds.some(id => !proof(id))) bad("A checklist referencia evidência inexistente.");
    if (check.status === "validated" && (!mayValidate || !check.evidenceIds.length)) bad("A validação manual exige permissão de gestão e evidência anexa.");
  }
  for (const generator of state.generators) validDate(generator.lastReadingDate, generator.id);
  for (const batch of state.fuelBatches) {
    validDate(batch.date, batch.id, year);
    if (!batch.generatorId || !generators.has(batch.generatorId)) bad("Lote sem gerador válido neste ano.");
    if (batch.proofEvidenceId && !proof(batch.proofEvidenceId)) bad("Lote referencia uma prova inexistente.");
    if (batch.zeroRatedConfirmed && (!mayValidate || batch.fuel !== "hvo" || !proof(batch.proofEvidenceId))) bad("HVO a fator zero exige confirmação manual autorizada e prova do lote anexa.");
  }
  const installation = state.installation;
  validDate(installation.operationStart, "início de operação");
  validDate(installation.tegeeExpiry, "validade TEGEE");
  validDate(installation.leedScoreDate, "score Arc");
  if (installation.officialCertificateEvidenceId && !proof(installation.officialCertificateEvidenceId)) bad("Certificado oficial sem evidência anexa válida.");
  // Ignore ordering from client and preserve the authoritative objects themselves.
  return { ...state, evidence: structuredClone(uploadedEvidence) };
}
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Base de dados indisponível." });
  return db;
}
type Database = Awaited<ReturnType<typeof database>>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
const predicate = (scope: Sin01Scope) => and(eq(workspaces.projectId, scope.projectId), eq(workspaces.year, scope.year));
function assertProject(project: { code: string; active: number } | undefined) {
  if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projeto não encontrado." });
  if (project.code !== "SIN01" || project.active !== 1) throw new TRPCError({ code: "FORBIDDEN", message: "Certificações apenas para o projeto SIN01 ativo." });
}
export function sin01StoredState(row?: Sin01CertificationWorkspaceRow): Sin01State {
  if (!row) return emptySin01State();
  try {
    if (Buffer.byteLength(row.stateJson, "utf8") > SIN01_MAX_STATE_BYTES) throw new Error("size");
    const state = sin01StateSchema.parse(JSON.parse(row.stateJson));
    return validateSin01State(state, row.year, state.evidence, true);
  } catch { throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Estado SIN01 persistido inválido. Contacte a administração." }); }
}
function workspace(scope: Sin01Scope, canEdit: boolean, row?: Sin01CertificationWorkspaceRow): Sin01Workspace {
  return { projectId: scope.projectId, year: scope.year, projectCode: "SIN01", revision: row?.revision ?? 0, updatedAt: row?.updatedAt ?? null, updatedBy: row?.updatedByName ?? null, canEdit, state: sin01StoredState(row) };
}
export async function readSin01Workspace(scope: Sin01Scope, canEdit: boolean): Promise<Sin01Workspace> {
  sin01ScopeSchema.parse(scope);
  const db = await database();
  const [project] = await db.select({ code: projects.code, active: projects.active }).from(projects).where(eq(projects.id, scope.projectId)).limit(1);
  assertProject(project);
  const [row] = await db.select().from(workspaces).where(predicate(scope)).limit(1);
  // A read of a new year deliberately never inserts an empty draft.
  return workspace(scope, canEdit, row);
}
export function assertSin01Revision(current: number, expected: number) {
  if (current !== expected || current >= 2147483647) throw sin01RevisionConflict();
}
async function locked(tx: Transaction, scope: Sin01WriteScope) {
  // Lock the existing parent first, including initial revision=0. This avoids
  // concurrent first-insert/gap-lock races; the unique project/year is a second guard.
  const [project] = await tx.select({ code: projects.code, active: projects.active }).from(projects).where(eq(projects.id, scope.projectId)).for("update");
  assertProject(project);
  const [row] = await tx.select().from(workspaces).where(predicate(scope)).for("update");
  assertSin01Revision(row?.revision ?? 0, scope.expectedRevision);
  return row;
}
function digest(state: Sin01State) { return createHash("sha256").update(JSON.stringify(state)).digest("hex"); }
async function persist(tx: Transaction, scope: Sin01WriteScope, old: Sin01CertificationWorkspaceRow | undefined, state: Sin01State, actor: User, action: "saved" | "evidence_uploaded") {
  const before = sin01StoredState(old);
  const now = Date.now();
  const actorName = (actor.fullName || actor.name || actor.email || `Utilizador ${actor.id}`).slice(0, 255);
  const values = { projectId: scope.projectId, year: scope.year, stateJson: JSON.stringify(state), revision: scope.expectedRevision + 1, updatedAt: now, updatedBy: actor.id, updatedByName: actorName };
  let id = old?.id;
  if (old) {
    const result = await tx.update(workspaces).set(values).where(and(predicate(scope), eq(workspaces.revision, scope.expectedRevision)));
    if (result[0].affectedRows !== 1) throw sin01RevisionConflict();
  } else {
    const result = await tx.insert(workspaces).values({ ...values, createdAt: now, createdBy: actor.id });
    id = result[0].insertId;
  }
  const summary = (value: Sin01State) => ({ sha256: digest(value), months: value.months.map(m => m.month), generatorCount: value.generators.length, fuelBatchCount: value.fuelBatches.length, zeroRatedBatchCount: value.fuelBatches.filter(b => b.zeroRatedConfirmed).length, checks: value.checks.map(c => ({ id: c.id, status: c.status, evidenceCount: c.evidenceIds.length })), evidenceCount: value.evidence.length });
  // No file bytes or client-supplied actor/timestamps in audit. Hashes bind each revision.
  await tx.insert(auditLog).values({ userId: actor.id, userName: actorName, action: `sin01_certifications_${action}`, entity: "sin01_certification_workspaces", entityId: id,
    oldValue: JSON.stringify({ revision: scope.expectedRevision, ...summary(before) }),
    newValue: JSON.stringify({ projectId: scope.projectId, year: scope.year, revision: values.revision, timestamp: now, changedSections: Object.keys(state).filter(k => JSON.stringify(before[k as keyof Sin01State]) !== JSON.stringify(state[k as keyof Sin01State])), ...(action === "evidence_uploaded" ? { uploadedEvidenceId: state.evidence.at(-1)?.id } : {}), ...summary(state) }) });
  return workspace(scope, true, { id: id!, ...values, createdAt: old?.createdAt ?? now, createdBy: old?.createdBy ?? actor.id });
}
export async function saveSin01Workspace(input: Sin01SaveInput, actor: User, documentManage = false): Promise<Sin01Workspace> {
  assertSin01Actor(actor, true, documentManage);
  const parsed = sin01SaveSchema.safeParse(input);
  if (!parsed.success) bad("Pedido SIN01 inválido.");
  const { state, ...scope } = parsed.data!;
  const db = await database();
  return db.transaction(async tx => {
    const row = await locked(tx, scope);
    const next = validateSin01State(state, scope.year, sin01StoredState(row).evidence, true);
    return persist(tx, scope, row, next, actor, "saved");
  });
}
export async function attachSin01Evidence(scope: Sin01WriteScope, evidence: Sin01Evidence, actor: User, documentManage = false): Promise<Sin01Workspace> {
  assertSin01Actor(actor, true, documentManage);
  sin01WriteScopeSchema.parse(scope);
  if (!evidence.fileKey.startsWith(`sin01-certifications/${scope.projectId}/${scope.year}/`) || evidence.createdBy !== actor.id) bad("Evidência fora do âmbito autorizado.");
  const db = await database();
  return db.transaction(async tx => {
    const row = await locked(tx, scope);
    const previous = sin01StoredState(row);
    if (previous.evidence.length >= 200 || previous.evidence.some(e => e.id === evidence.id || e.fileKey === evidence.fileKey)) bad("Limite de evidências ou referência duplicada.");
    const uploaded = [...previous.evidence, evidence];
    const state = validateSin01State({ ...previous, evidence: uploaded }, scope.year, uploaded, true);
    return persist(tx, scope, row, state, actor, "evidence_uploaded");
  });
}
/** Standalone download permission: same project membership/documentacao gate as RPC. */
export async function canReadSin01ProjectDocuments(user: User, projectId: number) {
  if (!canReadSin01Certifications(user.role) || user.accountStatus !== "active") return false;
  const db = await import("./db");
  const project = await db.getProjectById(projectId);
  if (!project || project.code !== "SIN01" || project.active !== 1) return false;
  if (["admin", "dono_obra"].includes(user.role)) return true;
  const assignments = await db.getUserProjects(user.id);
  const assignment = assignments.find(item => item.projectId === projectId);
  if (user.role === "pm") {
    if (!assignment) return false;
    if (!assignment.accessModules) return true; // Existing unconfigured PM default.
    try {
      const modules: unknown = JSON.parse(assignment.accessModules);
      const known = ["dashboard", "planos", "calendar", "timeline", "ficha", "residuos", "kpi", "operacao", "documentacao"];
      return Array.isArray(modules) && modules.every(m => typeof m === "string" && known.includes(m)) && modules.includes("documentacao");
    } catch { return false; }
  }
  if (assignment) return true;
  return Boolean(user.companyId && (await db.getProjectsForCompany(user.companyId)).some(item => item.projectId === projectId));
}
