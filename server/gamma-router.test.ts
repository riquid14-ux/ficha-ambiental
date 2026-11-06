import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { TrpcContext } from "./_core/context";
import type { GammaScalar, GammaWorkbook } from "../shared/gamma-workbook";
import { deriveGammaWorkbook } from "../shared/gamma-workbook";
const mocks = vi.hoisted(() => ({ getDb: vi.fn(), runtimeMode: "corporate" }));
vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./_core/env", () => ({ ENV: { get runtimeMode() { return mocks.runtimeMode; }, publicBaseUrl: "" } }));
vi.mock("drizzle-orm", async original => ({
  ...(await original<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value }),
  and: (...conditions: any[]) => ({ conditions }),
}));
import { gammaEditions, auditLog } from "../drizzle/schema";
import { createGammaRouter } from "./gamma-router";
import {
  gammaSourceDocument, validateGammaDocument, validateGammaRecordPatch, gammaPublicWorkbook,
  validateGammaProgramme, syncGammaProgrammeRules,
} from "./gamma-data";
import { GAMMA_MAX_DOCUMENT_BYTES } from "../shared/gamma-state";

const source: GammaWorkbook = {
  title: "GAMMA WIP",
  source: { filename: "private-source.xlsx", sha256: "a".repeat(64), sheets: ["01_Programme", "04_Timeline"] },
  sections: [
    { id: "programme", title: { pt: "Programa", en: "Programme" }, group: "programme", columns: [
      { key: "C", label: { pt: "Valor", en: "Value" }, type: "number", editable: true },
      { key: "E", label: { pt: "Estado", en: "Status" }, type: "status", editable: true },
      { key: "D", label: { pt: "Motivo", en: "Reason" }, type: "longtext", editable: true },
    ], rows: [{ id: "programme-8", values: { C: 100000, E: "Awaiting approval", D: "Source WIP" }, provenance: { sheet: "01_Programme", row: 8 } }] },
    { id: "timeline", title: { pt: "Cronograma", en: "Timeline" }, group: "planning", columns: [
      { key: "C", label: { pt: "Tarefa", en: "Task" }, type: "text", editable: true },
      { key: "K", label: { pt: "Início", en: "Start" }, type: "date", editable: true },
      { key: "L", label: { pt: "Fim", en: "End" }, type: "date", editable: true },
      { key: "G", label: { pt: "Dias", en: "Days" }, type: "number", editable: false, computed: true },
    ], rows: [{ id: "timeline-7", values: { C: "Original planning", K: "2027-02-01", L: "2027-03-01", G: 28 }, provenance: { sheet: "04_Timeline", row: 7 }, cells: { G: { sheet: "04_Timeline", address: "G7", value: 28, formula: { kind: "standard", text: "L7-K7" } } } }] },
    { id: "portfolio", title: { pt: "Portefólio", en: "Portfolio" }, group: "applications", columns: [
      { key: "B", label: { pt: "ID", en: "ID" }, type: "text", editable: true },
      { key: "AF", label: { pt: "Decisão", en: "Decision" }, type: "status", editable: true },
      { key: "AG", label: { pt: "Apoio", en: "Award" }, type: "number", editable: true },
      { key: "humanConfirmed", label: { pt: "Confirmação humana", en: "Human confirmation" }, type: "status", editable: true },
      { key: "decisionReason", label: { pt: "Motivo", en: "Reason" }, type: "longtext", editable: true },
    ], rows: [] },
  ],
  sourceSheets: [{ sheet: "PRIVATE", state: "hidden", maxRow: 1, maxColumn: 1, mergedRanges: [], cells: { A1: { sheet: "PRIVATE", address: "A1", value: "private-bank-contact" } }, validations: [], autoFilter: null, tables: [] }],
};
const rows = new Map<any, any[]>();
const operations: { table: any; kind: string }[] = [];
let failAudit = false;
let lockTail: Promise<unknown> = Promise.resolve();
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.conditions) return condition.conditions.every((item: any) => matches(row, item));
  return row[condition.column.name] === condition.value;
}
function fakeDb() {
  const db: any = {
    select: (fields?: any) => ({ from: (table: any) => {
      let condition: any;
      const query: any = {
        where: (value: any) => { condition = value; return query; },
        for: (value: string) => { operations.push({ table, kind: `lock:${value}` }); return query; },
        orderBy: () => query,
        then: (resolve: any, reject: any) => {
          operations.push({ table, kind: "select" });
          return Promise.resolve((rows.get(table) || []).filter(row => matches(row, condition)).map(row => fields ? Object.fromEntries(Object.entries(fields).map(([key, column]: any) => [key, row[column.name]])) : { ...row })).then(resolve, reject);
        },
      };
      return query;
    } }),
    insert: (table: any) => {
      let ignore = false;
      const builder: any = {
        ignore: () => { ignore = true; return builder; },
        values: (values: any) => {
          const run = () => {
            if (table === auditLog && failAudit) throw new Error("Audit failed");
            const data = rows.get(table)!;
            if (values.id && data.some(row => row.id === values.id)) {
              if (ignore) return [{ id: values.id }];
              throw new Error("Duplicate primary key");
            }
            const id = values.id ?? Math.max(0, ...data.map(row => row.id)) + 1;
            operations.push({ table, kind: ignore ? "insert-ignore" : "insert" });
            data.push({ id, ...values });
            return [{ id }];
          };
          return { $returningId: async () => run(), then: (resolve: any, reject: any) => Promise.resolve().then(run).then(resolve, reject) };
        },
      };
      return builder;
    },
    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
      operations.push({ table, kind: "update" });
      (rows.get(table) || []).filter(row => matches(row, condition)).forEach(row => Object.assign(row, values));
    } }) }),
    transaction: (callback: any) => {
      const next = lockTail.then(async () => {
        const snapshot = new Map(Array.from(rows, ([table, data]) => [table, structuredClone(data)]));
        try { return await callback(db); } catch (error) { snapshot.forEach((data, table) => rows.set(table, data)); throw error; }
      });
      lockTail = next.catch(() => {});
      return next;
    },
  };
  return db;
}
function caller(role = "admin", adapter = { load: () => structuredClone(source) }) {
  return createGammaRouter(adapter).createCaller({ user: { id: 7, name: "QA", role, totpEnabled: 1, mustChangePassword: 0 }, req: { protocol: "https", headers: {} }, res: {} } as unknown as TrpcContext);
}
const input = (values = { C: "Saved task" }) => ({ editionId: 1, sectionId: "timeline", recordId: "timeline-7", values, expectedRevision: 0 });
beforeEach(() => {
  rows.clear(); rows.set(gammaEditions, []); rows.set(auditLog, []);
  operations.length = 0; failAudit = false; lockTail = Promise.resolve(); mocks.runtimeMode = "corporate";
  vi.clearAllMocks(); mocks.getDb.mockResolvedValue(fakeDb());
});

describe("GAMMA corporate backend", () => {
  it.each(["user", "pm", "raa", "rap", "ee", "ee_partner", "observador"])("denies every route to %s", async role => {
    const api = caller(role);
    await expect(api.workspace({})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.listEditions()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.saveRecord(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.createEdition({ name: "Next" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.archiveRecord({ ...input(), values: undefined } as any)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("supports corporate scope in the managed hosting environment", async () => {
    mocks.runtimeMode = "managed";
    expect((await caller().workspace({})).edition.canEdit).toBe(true);
  });
  it("reads revision-zero source lazily without database writes or fabricated approval", async () => {
    const api = caller("dono_obra");
    const workspace = await api.workspace({});
    expect(workspace.edition).toMatchObject({ id: 1, revision: 0, persisted: false, updatedAt: null, appliedAt: null, canEdit: true, canConfigure: false });
    expect(workspace.workbook.sections[0].rows[0].values.E).toBe("Awaiting approval");
    expect(JSON.stringify(workspace)).not.toContain("private-bank-contact");
    expect(workspace.workbook.sourceSheets).toBeUndefined();
    expect(workspace.workbook.sections[1].rows[0].cells?.G?.formula).toBeDefined();
    expect(workspace.workbook.sections[1].rows[0].cells?.G?.comment).toBeUndefined();
    expect(workspace.workbook.sections[1].rows[0].cells?.G?.hyperlink).toBeUndefined();
    expect(await api.listEditions()).toHaveLength(1);
    expect(operations.every(operation => operation.kind === "select")).toBe(true);
  });
  it("permits operational writes by dono_obra but never programme settings or edition creation", async () => {
    const api = caller("dono_obra");
    await expect(api.saveRecord({ editionId: 1, sectionId: "programme", recordId: "programme-8", values: { C: 90000 }, expectedRevision: 0 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.createEdition({ name: "New" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await api.saveRecord(input())).edition.revision).toBe(1);
  });
  it("bootstrap is idempotent and concurrent stale first writes cannot overwrite", async () => {
    const api = caller();
    const results = await Promise.allSettled([api.saveRecord(input()), api.saveRecord(input({ C: "Other task" }))]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect((results.find(result => result.status === "rejected") as PromiseRejectedResult).reason.code).toBe("CONFLICT");
    expect(rows.get(gammaEditions)).toHaveLength(1);
    expect(rows.get(gammaEditions)![0].revision).toBe(1);
    expect(rows.get(auditLog)).toHaveLength(1);
    expect(operations.some(operation => operation.kind === "lock:update")).toBe(true);
  });
  it("rolls back the first bootstrap if revision or validation fails", async () => {
    await expect(caller().saveRecord({ ...input(), expectedRevision: 3 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(rows.get(gammaEditions)).toHaveLength(0);
    await expect(caller().saveRecord({ ...input(), values: { unknown: "not allowed" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(rows.get(gammaEditions)).toHaveLength(0);
  });
  it("keeps editions independent and reserves the imported edition's id", async () => {
    const api = caller();
    const edition = await api.createEdition({ name: "Next draft" });
    expect(edition).toMatchObject({ id: 2, name: "Next draft", revision: 0, appliedAt: null });
    await api.saveRecord({ ...input(), editionId: edition.id });
    expect((await api.workspace({ editionId: 2 })).edition.revision).toBe(1);
    expect((await api.workspace({ editionId: 1 })).workbook.sections[1].rows[0].values.C).toBe("Original planning");
  });
  it("archives logically without dropping source rows", async () => {
    const api = caller();
    await api.saveRecord(input());
    const result = await api.archiveRecord({ editionId: 1, sectionId: "timeline", recordId: "timeline-7", expectedRevision: 1 });
    expect(result.edition.revision).toBe(2);
    const snapshot = JSON.parse(rows.get(gammaEditions)![0].documentJson);
    expect(snapshot.sections.timeline).toHaveLength(1);
    expect(snapshot.sections.timeline[0].archivedAt).toBeGreaterThan(0);
    const again = await api.archiveRecord({ editionId: 1, sectionId: "timeline", recordId: "timeline-7", expectedRevision: 2 });
    expect(again.edition.revision).toBe(2);
  });
  it("redacts audit bodies and fails atomically if audit cannot persist", async () => {
    const api = caller();
    await api.saveRecord(input({ C: "private contact body" }));
    expect(JSON.stringify(rows.get(auditLog))).not.toContain("private contact body");
    expect(JSON.parse(rows.get(auditLog)![0].newValue)).toEqual({ sectionId: "timeline", recordId: "timeline-7", revision: 1 });
    failAudit = true;
    await expect(api.saveRecord({ ...input({ C: "Never persisted" }), expectedRevision: 1 })).rejects.toThrow("Audit failed");
    expect(rows.get(gammaEditions)![0].revision).toBe(1);
  });
  it("rejects protected computed columns, prototype keys, arbitrary metadata and oversized values", async () => {
    const api = caller();
    await expect(api.saveRecord({ ...input(), values: { G: 500 } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.saveRecord({ ...input(), values: { C: "x".repeat(4001) } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.saveRecord({ ...input(), values: JSON.parse('{"constructor":"bad"}') })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.saveRecord({ ...input(), computed: { G: 500 } } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("rejects reversed chronology, impossible dates and nonpositive ids", async () => {
    await expect(caller().saveRecord({ ...input(), values: { K: "2027-04-01", L: "2027-03-01" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().saveRecord({ ...input(), values: { K: "2027-02-31" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().workspace({ editionId: -1 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().workspace({ editionId: 2 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("allows drafts but requires explicit human confirmation and reason for approved/funded decisions", async () => {
    const api = caller();
    const draft = { editionId: 1, sectionId: "portfolio", values: { B: "Application 1", AF: "Draft" }, expectedRevision: 0 };
    const record = await api.saveRecord(draft);
    await expect(api.saveRecord({ ...draft, recordId: record.recordId, values: { AF: "Approved", AG: 1000 }, expectedRevision: 1 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.saveRecord({ ...draft, recordId: record.recordId, values: { AF: "Approved", AG: 1000, humanConfirmed: "yes", decisionReason: "Human committee decision" }, expectedRevision: 1 })).resolves.toMatchObject({ edition: { revision: 2 } });
  });
});

describe("GAMMA snapshot validation", () => {
  it("schema-validates the full actual user workbook", () => {
    const actual = JSON.parse(readFileSync(new URL("./gamma-workbook-source.json", import.meta.url), "utf8")) as GammaWorkbook;
    const document = gammaSourceDocument(actual);
    expect(Object.values(document.sections).reduce((sum, data) => sum + data.length, 0)).toBeGreaterThan(300);
    expect(Buffer.byteLength(JSON.stringify(document))).toBeLessThan(GAMMA_MAX_DOCUMENT_BYTES);
    expect(gammaPublicWorkbook(actual).sourceSheets).toBeUndefined();
  });
  it("rejects unknown sections, unknown columns, missing source rows and tampered provenance", () => {
    const document = gammaSourceDocument(source);
    expect(() => validateGammaDocument({ ...document, extra: true }, source)).toThrow();
    const unknown = structuredClone(document); unknown.sections.timeline[0].values.unknown = "bad";
    expect(() => validateGammaDocument(unknown, source)).toThrow();
    const missing = structuredClone(document); missing.sections.timeline = [];
    expect(() => validateGammaDocument(missing, source)).toThrow();
    const provenance = structuredClone(document); provenance.sections.timeline[0].provenance!.row = 99;
    expect(() => validateGammaDocument(provenance, source)).toThrow();
  });
  it("rejects the total row cap, document byte cap and dangerous property descriptors", () => {
    const tooMany = gammaSourceDocument(source);
    tooMany.sections.portfolio = Array.from({ length: 5001 }, (_, i) => ({ id: `record-${i}`, values: { B: "draft" } }));
    expect(() => validateGammaDocument(tooMany, source)).toThrow();
    const tooLarge = gammaSourceDocument(source);
    tooLarge.sections.portfolio = Array.from({ length: 600 }, (_, i) => ({ id: `record-${i}`, values: { decisionReason: "x".repeat(4000) } }));
    expect(() => validateGammaDocument(tooLarge, source)).toThrow();
    const getter = Object.defineProperty({}, "C", { enumerable: true, get: () => "bad" });
    expect(() => validateGammaRecordPatch(source.sections[1], getter as any)).toThrow();
  });
  it("protects source formula cells individually in mixed programme columns", () => {
    const section = structuredClone(source.sections[0]);
    section.rows[0].cells = { C: { sheet: "01_Programme", address: "C8", value: 100000, formula: { kind: "standard", text: "SUM(A:A)" } } };
    expect(() => validateGammaRecordPatch(section, { C: 500 }, { id: "programme-8", values: { C: 100000 } })).toThrow();
  });
  it("syncs parameters from trusted source coordinates and validates critical programme boundaries", () => {
    const actual = JSON.parse(readFileSync(new URL("./gamma-workbook-source.json", import.meta.url), "utf8")) as GammaWorkbook;
    const p = actual.rules!.parameters;
    actual.sections.find(s => s.id === "programme")!.rows.find(r => r.provenance?.row === p.totalFund.source.row)!.values.C = 90000;
    syncGammaProgrammeRules(actual);
    expect(p.totalFund.value).toBe(90000);
    expect(() => validateGammaProgramme(actual)).not.toThrow();
    p.tranche1Rate.value = 0.9; p.tranche2Rate.value = 0.9;
    expect(() => validateGammaProgramme(actual)).toThrow();
    p.tranche1Rate.value = 0.5; p.tranche2Rate.value = 0.3; p.committeeWeight.value = 1.1;
    expect(() => validateGammaProgramme(actual)).toThrow();
  });
});

describe("GAMMA actual-source router regressions", () => {
  const actual = JSON.parse(readFileSync(new URL("./gamma-workbook-source.json", import.meta.url), "utf8")) as GammaWorkbook;
  // Preserve the production adapter's derivation: raw closing-date caches are not current programme rules.
  const actualAdapter = {
    load: () => structuredClone(actual),
    derive: (workbook: GammaWorkbook) => deriveGammaWorkbook(workbook, "2026-11-06"),
  };
  const section = (workbook: GammaWorkbook, id: string) => workbook.sections.find(item => item.id === id)!;
  const storedDocument = () => JSON.parse(rows.get(gammaEditions)![0].documentJson);

  it("allows managed dono_obra to edit actual needs while programme configuration remains admin-only", async () => {
    mocks.runtimeMode = "managed";
    const api = caller("dono_obra", actualAdapter);
    const need = section(actual, "needs").rows[0];
    const programme = section(actual, "programme").rows.find(row => row.provenance?.row === actual.rules!.parameters.totalFund.source.row)!;
    await expect(api.saveRecord({ editionId: 1, sectionId: "programme", recordId: programme.id, values: { C: 90000 }, expectedRevision: 0 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(rows.get(gammaEditions)).toHaveLength(0);
    expect(rows.get(auditLog)).toHaveLength(0);
    await expect(api.saveRecord({ editionId: 1, sectionId: "needs", recordId: need.id, values: { C: "Operational need revised by owner" }, expectedRevision: 0 })).resolves.toMatchObject({ edition: { revision: 1, canEdit: true, canConfigure: false, appliedAt: null } });
    const workspace = await api.workspace({});
    expect(section(workspace.workbook, "needs").rows.find(row => row.id === need.id)!.values.C).toBe("Operational need revised by owner");
    expect(workspace.workbook.rules!.parameters.totalFund.value).toBe(actual.rules!.parameters.totalFund.value);
    await expect(api.saveRecord({ editionId: 1, sectionId: "programme", recordId: programme.id, values: { C: 90000 }, expectedRevision: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("admin", actualAdapter).saveRecord({ editionId: 1, sectionId: "programme", recordId: programme.id, values: { C: 90000 }, expectedRevision: 1 })).resolves.toMatchObject({ edition: { revision: 2 } });
    expect((await api.workspace({})).workbook.rules!.parameters.totalFund.value).toBe(90000);
    expect(rows.get(auditLog)).toHaveLength(2);
  });

  it("edits literal numeric budget-operations B but protects formula B per source row", async () => {
    const api = caller("dono_obra", actualAdapter);
    const budget = section(actual, "budget-operations");
    const literal = budget.rows.find(row => typeof row.values.B === "number" && !row.cells?.B?.formula)!;
    const formulas = budget.rows.filter(row => !!row.cells?.B?.formula);
    expect(budget.columns.find(column => column.key === "B")).toMatchObject({ type: "number", editable: true, computed: false });
    expect(formulas).toHaveLength(2);
    await expect(api.saveRecord({ editionId: 1, sectionId: budget.id, recordId: literal.id, values: { B: "1750" }, expectedRevision: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(rows.get(gammaEditions)).toHaveLength(0);
    await expect(api.saveRecord({ editionId: 1, sectionId: budget.id, recordId: literal.id, values: { B: 1750 }, expectedRevision: 0 })).resolves.toMatchObject({ edition: { revision: 1 } });
    const savedJson = rows.get(gammaEditions)![0].documentJson;
    for (const formula of formulas) {
      await expect(api.saveRecord({ editionId: 1, sectionId: budget.id, recordId: formula.id, values: { B: 1750 }, expectedRevision: 1 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Coluna calculada ou protegida." });
    }
    expect(rows.get(gammaEditions)![0]).toMatchObject({ revision: 1, documentJson: savedJson });
    expect(rows.get(auditLog)).toHaveLength(1);
    const derivedBudget = section((await api.workspace({})).workbook, budget.id);
    expect(derivedBudget.rows.find(row => row.id === literal.id)!.values.B).toBe(1750);
    const subtotal = budget.rows.filter(row => row.provenance!.row >= 17 && row.provenance!.row <= 22).reduce((sum, row) => sum + (row.id === literal.id ? 1750 : row.values.B as number), 0);
    expect(derivedBudget.rows.find(row => row.provenance?.row === 23)!.values.B).toBe(Math.round(subtotal * 0.1));
    expect(derivedBudget.rows.find(row => row.provenance?.row === 24)!.values.B).toBe(subtotal + Math.round(subtotal * 0.1));
    for (const formula of formulas) expect(derivedBudget.rows.find(row => row.id === formula.id)!.cells?.B?.formula).toEqual(formula.cells!.B.formula);
  });

  it("rejects zero and fractional assessment scores while accepting 1, 5 and null in incomplete drafts", async () => {
    const api = caller("dono_obra", actualAdapter);
    for (const key of ["C1", "C14"]) for (const score of [0, 1.5, 6]) {
      await expect(api.saveRecord({ editionId: 1, sectionId: "assessment", values: { applicationId: "QA-draft-only", [key]: score }, expectedRevision: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(rows.get(gammaEditions)).toHaveLength(0);
      expect(rows.get(auditLog)).toHaveLength(0);
    }
    let recordId: string | undefined;
    let expectedRevision = 0;
    for (const score of [1, 5, null]) {
      const saved = await api.saveRecord({ editionId: 1, sectionId: "assessment", recordId, values: { applicationId: "QA-draft-only", C1: score, C14: score }, expectedRevision });
      recordId = saved.recordId;
      expectedRevision += 1;
      expect(saved.edition).toMatchObject({ revision: expectedRevision, appliedAt: null });
      const workspace = await api.workspace({});
      const assessment = section(workspace.workbook, "assessment").rows.find(row => row.id === recordId)!;
      expect(assessment.values).toMatchObject({ C1: score, C14: score, score: null, eligibility: "PENDING CONFIRMATION", recommendation: "NO DECISION — MISSING RATIONALE" });
      expect(section(workspace.workbook, "portfolio").rows).toHaveLength(0);
      expect(workspace.derived!.automaticApproval).toBe(false);
    }
    expect(storedDocument().sections.assessment).toHaveLength(1);
    expect(rows.get(auditLog)).toHaveLength(3);
  });

  it("derives closing date before programme chronology validation when opening moves past the old closing", async () => {
    const api = caller("admin", actualAdapter);
    const parameters = actual.rules!.parameters;
    const originalClosing = parameters.closingDate.value;
    const opening = section(actual, "programme").rows.find(row => row.provenance?.row === parameters.openingDate.source.row)!;
    const closing = section(actual, "programme").rows.find(row => row.provenance?.row === parameters.closingDate.source.row)!;
    const nextOpening = "2027-04-15";
    expect(nextOpening > String(parameters.closingDate.value).slice(0, 10)).toBe(true);
    expect(closing.cells?.C?.formula).toBeDefined();
    await expect(api.saveRecord({ editionId: 1, sectionId: "programme", recordId: opening.id, values: { C: nextOpening }, expectedRevision: 0 })).resolves.toMatchObject({ edition: { revision: 1, appliedAt: null } });
    const expectedClosing = new Date(Date.parse(`${nextOpening}T00:00:00Z`) + (parameters.applicationPeriodDays.value as number) * 86_400_000).toISOString().slice(0, 10);
    const workspace = await api.workspace({});
    expect(workspace.workbook.rules!.parameters.openingDate.value).toBe(nextOpening);
    expect(workspace.workbook.rules!.parameters.closingDate.value).toBe(expectedClosing);
    expect(section(workspace.workbook, "programme").rows.find(row => row.id === closing.id)!.values.C).toBe(expectedClosing);
    expect(() => validateGammaProgramme(workspace.workbook)).not.toThrow();
    // The source formula/cache stays immutable in storage; only the derived workspace updates it.
    expect(storedDocument().sections.programme.find((row: any) => row.id === closing.id).values.C).toBe(closing.values.C);
    expect(actual.rules!.parameters.closingDate.value).toBe(originalClosing);
  });

  it("uses actual confirmation columns to guard programme, decisions and funding without applying or paying drafts", async () => {
    const api = caller("admin", actualAdapter);
    const programme = section(actual, "programme").rows.find(row => row.provenance?.row === actual.rules!.parameters.totalFund.source.row)!;
    const scenarios: { sectionId: string; recordId?: string; values: Record<string, GammaScalar> }[] = [
      { sectionId: "programme", recordId: programme.id, values: { E: "Approved" } },
      { sectionId: "decisions", recordId: section(actual, "decisions").rows[0].id, values: { H: "Decided" } },
      { sectionId: "portfolio", values: { B: "QA-funding-draft-only", AF: "Fund", AG: 1000 } },
      { sectionId: "contracts-payments", values: { applicationId: "QA-funding-draft-only", D: 1000, U: "To contract", J: null, M: null, P: null } },
    ];
    const confirmations: Record<string, GammaScalar>[] = [{}, { humanConfirmed: "No", decisionReason: "Committee rationale" }, { humanConfirmed: "Yes", decisionReason: "abcd" }];
    let expectedRevision = 0;
    for (const scenario of scenarios) {
      const columns = section(actual, scenario.sectionId).columns;
      expect(columns.find(column => column.key === "humanConfirmed")).toMatchObject({ editable: true, type: "status", options: ["Yes", "No"] });
      expect(columns.find(column => column.key === "decisionReason")).toMatchObject({ editable: true, type: "longtext" });
      for (const confirmation of confirmations) {
        await expect(api.saveRecord({ editionId: 1, ...scenario, values: { ...scenario.values, ...confirmation }, expectedRevision })).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Uma decisão aprovada ou financiada exige confirmação humana explícita e justificação." });
        expect(rows.get(auditLog)).toHaveLength(expectedRevision);
        if (expectedRevision === 0) expect(rows.get(gammaEditions)).toHaveLength(0);
        else expect(rows.get(gammaEditions)![0].revision).toBe(expectedRevision);
      }
      const saved = await api.saveRecord({ editionId: 1, ...scenario, values: { ...scenario.values, humanConfirmed: "Yes", decisionReason: "Teste" }, expectedRevision });
      expectedRevision += 1;
      expect(saved.edition).toMatchObject({ revision: expectedRevision, appliedAt: null });
      expect(storedDocument().sections[scenario.sectionId].find((row: any) => row.id === saved.recordId).values).toMatchObject({ ...scenario.values, humanConfirmed: "Yes", decisionReason: "Teste" });
    }
    const workspace = await api.workspace({});
    expect(workspace.edition).toMatchObject({ revision: 4, appliedAt: null });
    expect(workspace.derived!.automaticApproval).toBe(false);
    expect(section(workspace.workbook, "portfolio").rows[0].values).toMatchObject({ AF: "Fund", AG: 1000 });
    const contract = section(workspace.workbook, "contracts-payments").rows[0];
    expect(contract.values).toMatchObject({ D: 1000, U: "To contract", H: 500, K: 300, N: 200, Q: 0, R: 1000, J: null, M: null, P: null });
    expect(rows.get(gammaEditions)![0].appliedAt).toBeNull();
    expect(rows.get(auditLog)).toHaveLength(4);
    expect(operations.every(operation => operation.table === gammaEditions || operation.table === auditLog)).toBe(true);
  });

  it("sanitizes actual-source reads before and after persistence without leaking sourceSheets or private cell metadata", async () => {
    const api = caller("dono_obra", actualAdapter);
    const originalJson = JSON.stringify(actual);
    expect(actual.sourceSheets).toHaveLength(21);
    expect(actual.sections.some(item => item.templateRows?.length)).toBe(true);
    const privateFormula = section(actual, "budget-commitment").rows.find(row => row.cells?.B?.formula && row.cells.B.comment)!;
    expect(privateFormula.cells!.B.comment).toBeDefined();
    const assertSanitized = (workbook: GammaWorkbook) => {
      expect(workbook).not.toHaveProperty("sourceSheets");
      expect(JSON.stringify(workbook)).not.toContain('"sourceSheets"');
      for (const item of workbook.sections) {
        expect(item).not.toHaveProperty("templateRows");
        for (const row of item.rows) for (const cell of Object.values(row.cells ?? {})) {
          expect(cell.formula).toBeDefined();
          expect(cell).not.toHaveProperty("comment");
          expect(cell).not.toHaveProperty("hyperlink");
          expect(cell).not.toHaveProperty("numberFormat");
          expect(cell).not.toHaveProperty("type");
        }
      }
      const exposed = section(workbook, "budget-commitment").rows.find(row => row.id === privateFormula.id)!;
      expect(exposed.cells!.B.formula).toEqual(privateFormula.cells!.B.formula);
      expect(exposed.cells!.B.value).toBe(exposed.values.B);
    };
    assertSanitized((await api.workspace({})).workbook);
    expect(operations.every(operation => operation.kind === "select")).toBe(true);
    const need = section(actual, "needs").rows[0];
    await api.saveRecord({ editionId: 1, sectionId: "needs", recordId: need.id, values: { C: "QA persisted sanitization regression" }, expectedRevision: 0 });
    const persisted = await api.workspace({});
    expect(persisted.edition).toMatchObject({ revision: 1, persisted: true });
    assertSanitized(persisted.workbook);
    expect(rows.get(gammaEditions)![0].documentJson).not.toContain('"sourceSheets"');
    expect(JSON.stringify(actual)).toBe(originalJson);
  });
});
