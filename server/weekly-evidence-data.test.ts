import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { auditLog, evidenceFiles, evidenceImages, measureResponses, weeklySubmissions } from "../drizzle/schema";
import { assertWeeklyEvidenceEditable } from "./evidence-policy";

// Não importar a implementação de db.ts nem ler env/configuração real.
const isolated = vi.hoisted(() => ({
  getDb: vi.fn(),
  unexpectedDb: new Map<string, ReturnType<typeof vi.fn>>(),
  fetch: vi.fn(() => { throw new Error("Rede proibida nos doubles T02"); }),
}));
vi.mock("./db", () => new Proxy({ getDb: isolated.getDb }, {
  get(target, property) {
    if (property === "then") return undefined;
    if (typeof property !== "string") return Reflect.get(target, property);
    if (Object.hasOwn(target, property)) return Reflect.get(target, property);
    if (!isolated.unexpectedDb.has(property)) isolated.unexpectedDb.set(property, vi.fn(() => {
      throw new Error(`DB fora da transação T02: ${property}`);
    }));
    return isolated.unexpectedDb.get(property);
  },
}));
vi.mock("./_core/env", () => ({ ENV: { runtimeMode: "test", publicBaseUrl: "https://example.invalid" } }));

import { insertWeeklyEvidenceFileSafely, type WeeklyEvidenceInsertion } from "./weekly-evidence-data";

const fixedDate = new Date("2026-01-01T00:00:00.000Z");
const ids = { user: 993101, company: 993201, project: 993301, submission: 993401, measure: 993501, response: 993601, file: 993701 };
type SubmissionRow = { id: number; projectId: number | null; companyId: number; status: string };
type ResponseRow = { id: number; submissionId: number; measureId: number; status: string | null; observations: string | null; updatedAt?: Date };
type Row = Record<string, unknown>;
type State = { submission: SubmissionRow | undefined; responses: ResponseRow[]; files: Row[]; audits: Row[] };
const dialect = new MySqlDialect();
const input: WeeklyEvidenceInsertion = {
  submissionId: ids.submission, measureId: ids.measure,
  expectedProjectId: ids.project, expectedCompanyId: ids.company,
  actor: { id: ids.user, name: "Pessoa Fictícia T02", role: "ee" },
  file: { fileKey: `files/${ids.submission}/T02-effective-key-unique.png`,
    url: `/api/storage/object/files/${ids.submission}/T02-effective-key-unique.png`,
    filename: "T02-fake.png", mimeType: "image/png", fileSize: 24 },
};
function response(status: string | null = "C"): ResponseRow {
  return { id: ids.response, submissionId: ids.submission, measureId: ids.measure,
    status, observations: "Observação fictícia\nNão apagar ou normalizar.", updatedAt: fixedDate };
}
function cloneState(state: State): State {
  return { submission: state.submission ? { ...state.submission } : undefined,
    responses: state.responses.map(row => ({ ...row })), files: state.files.map(row => ({ ...row })),
    audits: state.audits.map(row => ({ ...row })) };
}

/** Double determinístico: só publica workingState após o callback confirmar.
 * select→from→where→limit→for('update') é executado, não inferido por regex.
 * Não simula a implementação/isolamento do servidor MySQL real.
 */
function databaseDouble(options: {
  status?: string; responses?: ResponseRow[]; missingSubmission?: boolean;
  projectId?: number | null; companyId?: number; failAudit?: boolean; failFile?: boolean;
  afterLock?: () => Promise<void>;
} = {}) {
  const committed: State = {
    submission: options.missingSubmission ? undefined : { id: ids.submission,
      projectId: options.projectId === undefined ? ids.project : options.projectId,
      companyId: options.companyId ?? ids.company, status: options.status ?? "draft" },
    responses: options.responses ?? [response()], files: [], audits: [],
  };
  const trace: string[] = [];
  const statements: { table: unknown; sql: string; params: unknown[] }[] = [];
  const insertAttempts: { table: unknown; values: Row; tx: unknown }[] = [];
  const transactions: unknown[] = [];
  let commits = 0;
  let rollbacks = 0;
  let nextResponseId = ids.response;
  let nextFileId = ids.file;
  const outside = vi.fn(() => { throw new Error("I/O fora do mesmo tx T02"); });
  const forbiddenMutation = vi.fn(() => { throw new Error("UPDATE/DELETE proibido no attachment T02"); });
  const transaction = vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
    trace.push("tx.begin");
    const working = cloneState(committed);
    let locked = false;
    const tx = {
      select: vi.fn(() => {
        trace.push("select");
        return {
          from: vi.fn((table: unknown) => {
            trace.push(table === weeklySubmissions ? "from.weekly" : "from.response");
            expect([weeklySubmissions, measureResponses]).toContain(table);
            return {
              where: vi.fn((condition: Parameters<MySqlDialect["sqlToQuery"]>[0]) => {
                const compiled = dialect.sqlToQuery(condition);
                statements.push({ table, sql: compiled.sql, params: compiled.params });
                trace.push("where");
                return {
                  limit: vi.fn((limit: number) => {
                    trace.push("limit.1");
                    expect(limit).toBe(1);
                    const readResponse = () => {
                      expect(table).toBe(measureResponses);
                      expect(locked).toBe(true);
                      trace.push("response.read");
                      return working.responses.filter(row => row.submissionId === input.submissionId && row.measureId === input.measureId).slice(0, limit);
                    };
                    return {
                      for: vi.fn(async (mode: string) => {
                        expect(table).toBe(weeklySubmissions);
                        expect(mode).toBe("update");
                        trace.push("lock.update");
                        locked = true;
                        if (options.afterLock) await options.afterLock();
                        return working.submission ? [{ ...working.submission }] : [];
                      }),
                      // Drizzle response query is awaitable without .for().
                      then: (resolve: (value: ResponseRow[]) => unknown, reject: (error: unknown) => unknown) => Promise.resolve().then(readResponse).then(resolve, reject),
                    };
                  }),
                };
              }),
            };
          }),
        };
      }),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (values: Row) => {
          expect(locked).toBe(true);
          insertAttempts.push({ table, values: { ...values }, tx });
          if (table === measureResponses) {
            trace.push("insert.response");
            const id = nextResponseId++;
            working.responses.push({ id, ...values } as ResponseRow);
            return [{ insertId: id, affectedRows: 1 }];
          }
          if (table === evidenceFiles) {
            trace.push("insert.file");
            if (options.failFile) throw new Error("T02-file-insert-failed");
            const id = nextFileId++;
            working.files.push({ id, ...values });
            return [{ insertId: id, affectedRows: 1 }];
          }
          expect(table).toBe(auditLog);
          trace.push("insert.audit");
          if (options.failAudit) throw new Error("T02-audit-insert-failed");
          working.audits.push({ ...values });
          return [{ insertId: 993801, affectedRows: 1 }];
        }),
      })),
      update: forbiddenMutation, delete: forbiddenMutation,
    };
    transactions.push(tx);
    try {
      const result = await callback(tx);
      Object.assign(committed, working);
      commits++;
      trace.push("tx.commit");
      return result;
    } catch (error) {
      rollbacks++;
      trace.push("tx.rollback");
      throw error;
    }
  });
  const database = { transaction, select: outside, insert: outside, update: outside, delete: outside, execute: outside };
  isolated.getDb.mockResolvedValue(database);
  return { database, committed, trace, statements, insertAttempts, transactions, outside, forbiddenMutation,
    get commits() { return commits; }, get rollbacks() { return rollbacks; } };
}
function assertSameTransaction(db: ReturnType<typeof databaseDouble>) {
  expect(db.database.transaction).toHaveBeenCalledTimes(1);
  expect(db.transactions).toHaveLength(1);
  for (const attempt of db.insertAttempts) expect(attempt.tx).toBe(db.transactions[0]);
  expect(db.outside).not.toHaveBeenCalled();
  expect(db.forbiddenMutation).not.toHaveBeenCalled();
}
function assertRollbackWithoutWrites(db: ReturnType<typeof databaseDouble>) {
  expect(db.commits).toBe(0);
  expect(db.rollbacks).toBe(1);
  expect(db.committed.files).toEqual([]);
  expect(db.committed.audits).toEqual([]);
  assertSameTransaction(db);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", isolated.fetch);
  isolated.getDb.mockResolvedValue(null);
});
afterEach(() => {
  expect(isolated.fetch).not.toHaveBeenCalled();
  for (const mock of isolated.unexpectedDb.values()) expect(mock).not.toHaveBeenCalled();
});
afterAll(() => { vi.unstubAllGlobals(); });

describe("T02 — helper real de persistência e auditoria na mesma transação", () => {
  it.each(["C", "NC", "I", "NA", null])("preserva status %s, observações, id e timestamp da resposta existente", async status => {
    const original = Object.freeze(response(status));
    const before = { ...original };
    const db = databaseDouble({ responses: [original] });
    await expect(insertWeeklyEvidenceFileSafely(input)).resolves.toEqual({ id: ids.file, responseId: ids.response });
    expect(db.committed.responses).toEqual([before]);
    expect(original).toEqual(before);
    expect(db.insertAttempts.map(row => row.table)).toEqual([evidenceFiles, auditLog]);
    expect(db.committed.files).toEqual([{ id: ids.file, responseId: ids.response, ...input.file }]);
    expect(db.trace).toEqual(["tx.begin", "select", "from.weekly", "where", "limit.1", "lock.update", "select", "from.response", "where", "limit.1", "response.read", "insert.file", "insert.audit", "tx.commit"]);
    expect(db.commits).toBe(1);
    expect(db.rollbacks).toBe(0);
    assertSameTransaction(db);
  });
  it("cria resposta ausente vazia antes de arquivo/auditoria; não muda estado da ficha", async () => {
    const db = databaseDouble({ responses: [] });
    const originalSubmission = { ...db.committed.submission };
    await expect(insertWeeklyEvidenceFileSafely(input)).resolves.toEqual({ id: ids.file, responseId: ids.response });
    expect(db.committed.responses).toEqual([{ id: ids.response, submissionId: ids.submission, measureId: ids.measure, status: null, observations: null }]);
    expect(db.insertAttempts.map(row => row.table)).toEqual([measureResponses, evidenceFiles, auditLog]);
    expect(db.committed.submission).toEqual(originalSubmission);
    expect(db.trace.indexOf("insert.response")).toBeLessThan(db.trace.indexOf("insert.file"));
    expect(db.trace.indexOf("insert.file")).toBeLessThan(db.trace.indexOf("insert.audit"));
    assertSameTransaction(db);
  });
  it("duas adições sequenciais reutilizam a resposta criada, sem segundo insert de resposta", async () => {
    const db = databaseDouble({ responses: [] });
    await insertWeeklyEvidenceFileSafely(input);
    await insertWeeklyEvidenceFileSafely({ ...input, file: { ...input.file, fileKey: "files/T02-second-unique.png" } });
    expect(db.committed.responses).toHaveLength(1);
    expect(db.committed.files).toHaveLength(2);
    expect(db.committed.audits).toHaveLength(2);
    expect(db.insertAttempts.filter(row => row.table === measureResponses)).toHaveLength(1);
    expect(db.commits).toBe(2);
    expect(db.forbiddenMutation).not.toHaveBeenCalled();
    expect(db.outside).not.toHaveBeenCalled();
  });
  it("seleciona ficha por id com FOR UPDATE e resposta pelo par submissão/medida", async () => {
    const db = databaseDouble();
    await insertWeeklyEvidenceFileSafely(input);
    expect(db.statements).toHaveLength(2);
    expect(db.statements[0]).toMatchObject({ table: weeklySubmissions, params: [ids.submission] });
    expect(db.statements[0].sql).toContain("`weekly_submissions`.`id`");
    expect(db.statements[1]).toMatchObject({ table: measureResponses, params: [ids.submission, ids.measure] });
    expect(db.statements[1].sql).toContain("`measure_responses`.`submissionId`");
    expect(db.statements[1].sql).toContain("`measure_responses`.`measureId`");
    expect(db.trace.indexOf("lock.update")).toBeLessThan(db.trace.indexOf("response.read"));
    assertSameTransaction(db);
  });
  it.each(["submitted", "under_review", "approved"].flatMap(status => ["admin", "dono_obra"].map(role => ({ status, role }))))("correção $role/$status conserva decisão e audita motivo normalizado e chave efetiva", async ({ status, role }) => {
    const db = databaseDouble({ status });
    const before = cloneState(db.committed);
    await insertWeeklyEvidenceFileSafely({ ...input, actor: { ...input.actor, role }, reason: "  Motivo fictício de correção T02  " });
    expect(db.committed.submission).toEqual(before.submission);
    expect(db.committed.responses).toEqual(before.responses);
    expect(db.committed.audits).toHaveLength(1);
    const audit = db.committed.audits[0];
    expect(audit).toMatchObject({ userId: ids.user, userName: input.actor.name, action: "evidence_file_added", entity: "evidence_files", entityId: ids.file, oldValue: null });
    expect(JSON.parse(audit.newValue as string)).toEqual({ submissionId: ids.submission,
      responseId: ids.response, measureId: ids.measure, projectId: ids.project, companyId: ids.company,
      fileKey: input.file.fileKey, status, reason: "Motivo fictício de correção T02" });
    assertSameTransaction(db);
  });
  it("adição sem motivo em draft regista reason null, não log genérico como auditoria de negócio", async () => {
    const db = databaseDouble();
    await insertWeeklyEvidenceFileSafely(input);
    expect(db.committed.audits[0].action).toBe("evidence_file_added");
    expect(JSON.parse(db.committed.audits[0].newValue as string).reason).toBeNull();
    expect(db.insertAttempts).toHaveLength(2);
    assertSameTransaction(db);
  });
  it("usa somente schema atual: não escreve/consulta tombstones das duas tabelas de evidência", async () => {
    const db = databaseDouble();
    await insertWeeklyEvidenceFileSafely(input);
    for (const table of [evidenceFiles, evidenceImages]) {
      for (const field of ["deletedAt", "deletedBy", "deletedReason"]) expect(Object.hasOwn(table, field)).toBe(false);
    }
    expect(db.statements.map(statement => statement.table)).toEqual([weeklySubmissions, measureResponses]);
    for (const row of db.insertAttempts) {
      for (const field of ["deletedAt", "deletedBy", "deletedReason"]) expect(row.values).not.toHaveProperty(field);
    }
  });
});

describe("T02 — revalidação depois do precheck, falha segura e rollback simulado", () => {
  it.each(["submitted", "under_review", "approved", "deleted", "unknown"].flatMap(status => ["ee", "rap"].map(role => ({ status, role }))))("precheck draft passa mas lock lê $status e recusa $role sem inserir", async ({ status, role }) => {
    expect(() => assertWeeklyEvidenceEditable(role, "draft")).not.toThrow();
    const db = databaseDouble({ status });
    await expect(insertWeeklyEvidenceFileSafely({ ...input, actor: { ...input.actor, role } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.trace).toContain("lock.update");
    expect(db.trace).not.toContain("response.read");
    expect(db.insertAttempts).toEqual([]);
    assertRollbackWithoutWrites(db);
  });
  it.each(["deleted", "unknown"].flatMap(status => ["admin", "dono_obra"].map(role => ({ status, role }))))("$role não contorna $status com motivo válido", async ({ status, role }) => {
    const db = databaseDouble({ status });
    await expect(insertWeeklyEvidenceFileSafely({ ...input, actor: { ...input.actor, role }, reason: "Motivo válido administrativo" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.insertAttempts).toEqual([]);
    assertRollbackWithoutWrites(db);
  });
  it.each([{ label: "projeto", projectId: ids.project + 1 }, { label: "empresa", companyId: ids.company + 1 }, { label: "projeto removido", projectId: null }])("recusa âmbito $label alterado desde precheck inclusive Admin", async ({ projectId, companyId }) => {
    const db = databaseDouble({ projectId, companyId });
    await expect(insertWeeklyEvidenceFileSafely({ ...input, actor: { ...input.actor, role: "admin" }, reason: "Motivo administrativo válido" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.insertAttempts).toEqual([]);
    expect(db.trace).not.toContain("response.read");
    assertRollbackWithoutWrites(db);
  });
  it.each(["raa", "observador", "pm", "user", "ee_partner"])("helper também recusa papel %s", async role => {
    const db = databaseDouble();
    await expect(insertWeeklyEvidenceFileSafely({ ...input, actor: { ...input.actor, role } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.insertAttempts).toEqual([]);
    assertRollbackWithoutWrites(db);
  });
  it("ficha ausente depois do precheck provoca NOT_FOUND sem insert", async () => {
    const db = databaseDouble({ missingSubmission: true });
    await expect(insertWeeklyEvidenceFileSafely(input)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.insertAttempts).toEqual([]);
    assertRollbackWithoutWrites(db);
  });
  it.each([true, false])("falha da auditoria reverte arquivo e eventual resposta (resposta existente=%s)", async existing => {
    const db = databaseDouble({ failAudit: true, responses: existing ? [response()] : [] });
    const before = cloneState(db.committed);
    await expect(insertWeeklyEvidenceFileSafely(input)).rejects.toThrow("T02-audit-insert-failed");
    expect(db.insertAttempts.map(row => row.table)).toEqual(existing ? [evidenceFiles, auditLog] : [measureResponses, evidenceFiles, auditLog]);
    expect(db.committed).toEqual(before);
    expect(db.trace.at(-1)).toBe("tx.rollback");
    assertRollbackWithoutWrites(db);
  });
  it("falha de arquivo reverte resposta recém-criada e não tenta auditoria de sucesso", async () => {
    const db = databaseDouble({ failFile: true, responses: [] });
    await expect(insertWeeklyEvidenceFileSafely(input)).rejects.toThrow("T02-file-insert-failed");
    expect(db.insertAttempts.map(row => row.table)).toEqual([measureResponses, evidenceFiles]);
    expect(db.committed.responses).toEqual([]);
    assertRollbackWithoutWrites(db);
  });
  it("getDb null falha fechado; não devolve sucesso nem tenta conexão alternativa", async () => {
    await expect(insertWeeklyEvidenceFileSafely(input)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(isolated.getDb).toHaveBeenCalledTimes(1);
  });
  it("getDb rejeitado propaga falha em vez de devolver sucesso", async () => {
    isolated.getDb.mockRejectedValueOnce(new Error("T02-database-unavailable"));
    await expect(insertWeeklyEvidenceFileSafely(input)).rejects.toThrow("T02-database-unavailable");
    expect(isolated.getDb).toHaveBeenCalledTimes(1);
  });
  it("não confirma antes da barreira do lock e da auditoria; ausência de writes enquanto espera", async () => {
    let release!: () => void;
    const lockBarrier = new Promise<void>(resolve => { release = resolve; });
    const db = databaseDouble({ afterLock: () => lockBarrier });
    let settled = false;
    const pending = insertWeeklyEvidenceFileSafely(input).then(result => { settled = true; return result; });
    await vi.waitFor(() => expect(db.trace).toContain("lock.update"));
    expect(settled).toBe(false);
    expect(db.insertAttempts).toEqual([]);
    expect(db.committed.files).toEqual([]);
    expect(db.commits).toBe(0);
    release();
    await expect(pending).resolves.toEqual({ id: ids.file, responseId: ids.response });
    expect(settled).toBe(true);
    expect(db.trace.indexOf("insert.audit")).toBeLessThan(db.trace.indexOf("tx.commit"));
    assertSameTransaction(db);
  });
});
