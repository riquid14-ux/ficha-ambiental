import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import type { RegisterInput, StandardsRegisterRecord } from "../shared/standards-register-types";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), audit: vi.fn(), llm: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb, insertAuditLog: mocks.audit }));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.llm }));
vi.mock("drizzle-orm", async importOriginal => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (column: any, value: any) => ({ column, value, op: "eq" }),
    inArray: (column: any, value: any) => ({ column, value, op: "in" }),
    and: (...conditions: any[]) => ({ conditions, op: "and" }),
  };
});
import { projects, standardsRegister, standardsAssessments, standardsEvidence } from "../drizzle/schema";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { REGULATORY_DOSSIERS } from "../shared/regulatory-catalog";
import { createStandardsRegisterRouter } from "./standards-register-router";

const rows = new Map<any, any[]>();
const operations: { kind: string; table?: any; condition?: any; lock?: string; values?: any }[] = [];
let nextId = 100;
let ignoreRegisterScope = false;
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.op === "and") return condition.conditions.every((part: any) => matches(row, part));
  return condition.op === "in" ? condition.value.includes(row[condition.column.name]) : row[condition.column.name] === condition.value;
}
function fakeDatabase() {
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any, limit: number | undefined, lock: string | undefined;
        const query: any = {
          where: (value: any) => { condition = value; return query; },
          limit: (value: number) => { limit = value; return query; },
          for: (value: string) => { lock = value; return query; },
          then: (resolve: any, reject: any) => {
            operations.push({ kind: "select", table, condition, lock });
            let result = (rows.get(table) || []).filter(row => ignoreRegisterScope && table === standardsRegister ? true : matches(row, condition));
            if (limit !== undefined) result = result.slice(0, limit);
            result = result.map(row => fields ? Object.fromEntries(Object.entries(fields).map(([name, column]: any) => [name, row[column.name]])) : { ...row });
            return Promise.resolve(result).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) => ({
        $returningId: async () => {
          operations.push({ kind: "insert", table, values: value });
          const id = nextId++;
          rows.get(table)!.push({ id, createdAt: new Date(), ...value });
          return [{ id }];
        },
      }),
    }),
    update: (table: any) => ({
      set: (value: any) => ({
        where: async (condition: any) => {
          operations.push({ kind: "update", table, condition, values: value });
          rows.get(table)!.filter(row => matches(row, condition)).forEach(row => Object.assign(row, value));
        },
      }),
    }),
    transaction: async (fn: any) => {
      operations.push({ kind: "transaction" });
      const snapshot = new Map(Array.from(rows, ([table, values]) => [table, values.map(row => ({ ...row }))]));
      try {
        const result = await fn(db);
        operations.push({ kind: "commit" });
        return result;
      } catch (error) {
        snapshot.forEach((values, table) => rows.set(table, values));
        operations.push({ kind: "rollback" });
        throw error;
      }
    },
  };
  return db;
}
function context(role = "admin"): TrpcContext {
  return {
    user: { id: 5000, role, name: "Reviewer", fullName: "Human Reviewer", email: "reviewer@example.com", openId: "fixture", totpEnabled: 1, mustChangePassword: 0 },
    req: { protocol: "https", headers: {} }, res: {},
  } as unknown as TrpcContext;
}
function caller(role = "admin", allowed = [1], candidates = allowed) {
  const assertProjectAccess = vi.fn(async (_user, id: number) => {
    if (!allowed.includes(id)) throw new TRPCError({ code: "FORBIDDEN", message: "Project or documentacao module denied" });
    return { id };
  });
  const getAccessibleProjectIds = vi.fn(async () => candidates);
  const ctx = context(role);
  return { api: createStandardsRegisterRouter({ assertProjectAccess, getAccessibleProjectIds }).createCaller(ctx), assertProjectAccess, getAccessibleProjectIds, ctx };
}
function input(overrides: Partial<RegisterInput> = {}): RegisterInput {
  return {
    projectId: 1, kind: "planning", title: "Planning assessment", status: "planned", jurisdiction: "PT",
    authority: null, legalReference: null, sourceUrl: null, dossierId: null, linkedIsoIds: [], responsible: null,
    dueAt: null, nextReviewAt: null, decision: null, notes: null, capacityMw: null, capacityKind: "none", ...overrides,
  };
}
function confirmed(overrides: Partial<RegisterInput> = {}): RegisterInput {
  return input({ status: "confirmed", sourceUrl: "https://apambiente.pt/decision", decision: "Human review confirmed applicability and the documented project decision.", ...overrides });
}
function record(id = 10, projectId = 1): StandardsRegisterRecord {
  const { linkedIsoIds: _, ...fields } = input({ projectId });
  return { id, ...fields, linkedIsoIdsJson: "[]", createdBy: 7, reviewedBy: null, reviewedAt: null, updatedAt: new Date() };
}
beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  rows.set(projects, [{ id: 1 }, { id: 2 }]);
  rows.set(standardsRegister, [record(), record(20, 2)]);
  rows.set(standardsAssessments, [{ id: 300, projectId: 1, standardId: STANDARD_CATALOG[0].id, status: "in_progress" }]);
  rows.set(standardsEvidence, [{ id: 400, projectId: 1, sourceUrl: "https://example.com/iso-evidence" }]);
  operations.length = 0;
  nextId = 100;
  ignoreRegisterScope = false;
  mocks.getDb.mockResolvedValue(fakeDatabase());
  mocks.audit.mockResolvedValue(undefined);
});

describe("Register roles and project boundaries", () => {
  it.each(["user", "ee", "ee_partner", "rap", "observador"])("blocks %s before discovery, authorization or data", async role => {
    const c = caller(role);
    await expect(c.api.workspace({})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(c.api.save(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(c.assertProjectAccess).not.toHaveBeenCalled();
    expect(c.getAccessibleProjectIds).not.toHaveBeenCalled();
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("requires authentication", async () => {
    const api = createStandardsRegisterRouter({ assertProjectAccess: vi.fn(), getAccessibleProjectIds: vi.fn() }).createCaller({ ...context(), user: null });
    await expect(api.workspace({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(api.save(input())).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("RAA is scoped read-only, including confirmation", async () => {
    const c = caller("raa");
    expect(await c.api.workspace({ projectId: 1 })).toMatchObject({ records: [{ id: 10 }], canWrite: false });
    await expect(c.api.save(confirmed())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(c.api.workspace({ projectId: 2 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it.each(["admin", "dono_obra", "pm"])("allows %s to write an authorized project and review explicitly", async role => {
    const c = caller(role);
    expect((await c.api.workspace({ projectId: 1 })).canWrite).toBe(true);
    expect(await c.api.save(confirmed())).toEqual({ id: 100 });
    expect(rows.get(standardsRegister)![2].reviewedBy).toBe(c.ctx.user!.id);
  });
  it.each(["workspace", "save"])("enforces PM assignment/module callback before %s data work", async endpoint => {
    const c = caller("pm", []);
    const action = endpoint === "workspace" ? c.api.workspace({ projectId: 1 }) : c.api.save(input());
    await expect(action).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(c.assertProjectAccess).toHaveBeenCalledWith(c.ctx.user, 1);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each(["admin", "dono_obra", "pm", "raa"])("reauthorizes each %s portfolio candidate and never enables aggregate writes", async role => {
    const c = caller(role, [1], [1, 2, 1, -1, 0, 1.5, 2147483648]);
    const result = await c.api.workspace({});
    expect(result.records.map(row => row.id)).toEqual([10]);
    expect(result.canWrite).toBe(false);
    expect(result.dossiers).toEqual(REGULATORY_DOSSIERS);
    expect(c.assertProjectAccess.mock.calls.map(call => call[1])).toEqual([1, 2]);
    expect(operations.every(op => op.kind === "select" && op.table === standardsRegister)).toBe(true);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("filters leaked persistence rows as defence in depth", async () => {
    ignoreRegisterScope = true;
    expect((await caller("pm").api.workspace({ projectId: 1 })).records.map(row => row.id)).toEqual([10]);
    expect((await caller("raa").api.workspace({})).records.map(row => row.id)).toEqual([10]);
  });
  it("empty access returns catalog without database work", async () => {
    expect(await caller("raa", []).api.workspace({})).toEqual({ records: [], dossiers: REGULATORY_DOSSIERS, canWrite: false });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("skips NOT_FOUND discovery candidates, but does not swallow infrastructure errors", async () => {
    const c = caller("pm", [1], [1, 2]);
    c.assertProjectAccess.mockRejectedValueOnce(new TRPCError({ code: "NOT_FOUND" }));
    expect((await c.api.workspace({})).records).toEqual([]);
    c.assertProjectAccess.mockRejectedValueOnce(new Error("Authorization unavailable"));
    await expect(c.api.workspace({})).rejects.toThrow("Authorization unavailable");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([{ id: 20, projectId: 1 }, { id: 10, projectId: 2 }])("rejects cross-project ID edits without transferring records %j", async key => {
    const before = rows.get(standardsRegister)!.map(row => ({ ...row }));
    await expect(caller("admin", [1, 2]).api.save(input(key))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(rows.get(standardsRegister)).toEqual(before);
    expect(operations.some(op => op.kind === "update" || op.kind === "insert")).toBe(false);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("locks project then existing ID+project, and excludes projectId/creator from update values", async () => {
    await caller().api.save(input({ id: 10, title: "Updated project record" }));
    expect(operations[0].kind).toBe("transaction");
    expect(operations[1]).toMatchObject({ kind: "select", table: projects, lock: "update" });
    expect(operations[2]).toMatchObject({ kind: "select", table: standardsRegister, lock: "update" });
    const update = operations.find(op => op.kind === "update")!;
    expect(update.condition.conditions.map((c: any) => [c.column.name, c.value])).toEqual([["id", 10], ["projectId", 1]]);
    expect(update.values).not.toHaveProperty("projectId");
    expect(update.values).not.toHaveProperty("createdBy");
    expect(rows.get(standardsRegister)![0].createdBy).toBe(7);
  });
});

describe("Manual register lifecycle and metadata audits", () => {
  it("new drafts store links without inferring confirmation or allocating capacity", async () => {
    const dossier = REGULATORY_DOSSIERS[0];
    const c = caller();
    const result = await c.api.save(input({ dossierId: dossier.id, jurisdiction: dossier.jurisdiction, linkedIsoIds: dossier.linkedIsoIds }));
    expect(result).toEqual({ id: 100 });
    expect(rows.get(standardsRegister)![2]).toMatchObject({ status: "planned", sourceUrl: null, reviewedBy: null, reviewedAt: null, capacityMw: null, capacityKind: "none", createdBy: c.ctx.user!.id });
    const log = mocks.audit.mock.calls[0];
    expect(log.slice(0, 5)).toEqual([5000, "Human Reviewer", "standards_register_created", "standards_register", 100]);
    expect(log[5]).toBeNull();
    expect(JSON.parse(log[6]).linkedIsoIdsJson).toBe(JSON.stringify(dossier.linkedIsoIds));
  });
  it("records server review only for explicit confirmation; draft edits clear review", async () => {
    const c = caller("pm");
    await c.api.save(confirmed({ id: 10 }));
    expect(rows.get(standardsRegister)![0]).toMatchObject({ reviewedBy: 5000, status: "confirmed" });
    expect(rows.get(standardsRegister)![0].reviewedAt).toBeGreaterThan(0);
    await c.api.save(input({ id: 10, status: "under_review", notes: "Updated draft details", nextReviewAt: Date.now() + 1000 }));
    expect(rows.get(standardsRegister)![0]).toMatchObject({ status: "under_review", reviewedBy: null, reviewedAt: null });
    const log = mocks.audit.mock.calls[1];
    expect(log[2]).toBe("standards_register_updated");
    expect(JSON.parse(log[5])).toMatchObject({ status: "confirmed", reviewedBy: 5000 });
    expect(JSON.parse(log[6])).toMatchObject({ status: "under_review", reviewedBy: null, notes: "Updated draft details" });
    expect(rows.get(standardsRegister)).toHaveLength(2);
  });
  it.each([{ sourceUrl: null }, { decision: null }, { decision: "Approved" }, { decision: " ".repeat(30) }])("rejects unsupported confirmation %j", async override => {
    await expect(caller().api.save(confirmed(override))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("accepts a 15-character decision and normalizes the HTTPS source without fetching", async () => {
    await caller().api.save(confirmed({ decision: "123456789012345", sourceUrl: "https://APAMBIENTE.PT" }));
    expect(rows.get(standardsRegister)![2].sourceUrl).toBe("https://apambiente.pt/");
    expect(mocks.llm).not.toHaveBeenCalled();
  });
  it("not_applicable requires a reason, but no source and no confirmation reviewer", async () => {
    await expect(caller().api.save(input({ status: "not_applicable", decision: "N/A" }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await caller().api.save(input({ status: "not_applicable", decision: "Not applicable to this project's documented scope." }));
    expect(rows.get(standardsRegister)![2]).toMatchObject({ status: "not_applicable", sourceUrl: null, reviewedBy: null, reviewedAt: null });
  });
  it("UK references do not imply applicability or confirmation", async () => {
    const uk = REGULATORY_DOSSIERS.find(d => d.jurisdiction === "UK")!;
    const c = caller();
    await c.api.save(input({ kind: "radar", jurisdiction: "UK", dossierId: uk.id, sourceUrl: uk.officialUrl, linkedIsoIds: uk.linkedIsoIds }));
    expect(rows.get(standardsRegister)![2]).toMatchObject({ jurisdiction: "UK", status: "planned", reviewedBy: null, capacityMw: null });
    await expect(c.api.save(input({ kind: "radar", jurisdiction: "PT", dossierId: uk.id }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.api.save(confirmed({ kind: "radar", jurisdiction: "UK", dossierId: uk.id, decision: null }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("every write and aggregate leaves ISO assessments/evidence unchanged", async () => {
    const isoBefore = rows.get(standardsAssessments)!.map(row => ({ ...row }));
    const evidenceBefore = rows.get(standardsEvidence)!.map(row => ({ ...row }));
    const c = caller();
    await c.api.save(confirmed({ id: 10, kind: "obligation", linkedIsoIds: [STANDARD_CATALOG[0].id] }));
    await c.api.save(input({ kind: "radar", linkedIsoIds: [STANDARD_CATALOG[0].id] }));
    operations.length = 0;
    mocks.audit.mockClear();
    const workspace = await c.api.workspace({});
    expect(workspace.records).toHaveLength(2);
    expect(rows.get(standardsAssessments)).toEqual(isoBefore);
    expect(rows.get(standardsEvidence)).toEqual(evidenceBefore);
    expect(operations.every(op => op.kind === "select" && op.table === standardsRegister)).toBe(true);
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.llm).not.toHaveBeenCalled();
  });
  it("awaits audit inside the transaction and rolls back on audit failure", async () => {
    const original = { ...rows.get(standardsRegister)![0] };
    mocks.audit.mockImplementationOnce(async () => {
      expect(operations.some(op => op.kind === "commit")).toBe(false);
      throw new Error("Audit unavailable");
    });
    await expect(caller().api.save(confirmed({ id: 10 }))).rejects.toThrow("Audit unavailable");
    expect(rows.get(standardsRegister)![0]).toEqual(original);
    expect(operations.at(-1)?.kind).toBe("rollback");
  });
  it("fails closed for missing projects and unavailable database", async () => {
    await expect(caller("admin", [3]).api.save(input({ projectId: 3 }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    mocks.getDb.mockResolvedValue(null);
    await expect(caller().api.save(input())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    await expect(caller().api.workspace({ projectId: 1 })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("Grid capacity is explicit and never fabricated", () => {
  it.each(["planning", "permit", "obligation", "radar"] as const)("rejects capacity on %s", async kind => {
    await expect(caller().api.save(input({ kind, capacityMw: 0 }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().api.save(input({ kind, capacityKind: "requested" }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([
    { capacityMw: 12, capacityKind: "none" },
    { capacityMw: null, capacityKind: "requested" },
    { capacityMw: null, capacityKind: "confirmed" },
    { capacityMw: 12, capacityKind: "confirmed", status: "planned" },
    { capacityMw: -1, capacityKind: "requested" },
    { capacityMw: Infinity, capacityKind: "requested" },
    { capacityMw: NaN, capacityKind: "requested" },
  ])("rejects inconsistent grid state %j", async override => {
    await expect(caller().api.save(input({ kind: "grid", ...override } as Partial<RegisterInput>))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([0, 0.125, 150])("stores requested %s MW with no allocated/confirmed capacity", async capacityMw => {
    await caller().api.save(input({ kind: "grid", capacityKind: "requested", capacityMw }));
    expect(rows.get(standardsRegister)![2]).toMatchObject({ capacityMw, capacityKind: "requested", status: "planned", reviewedBy: null });
  });
  it.each([0, 0.125, 150])("stores explicitly reviewed confirmed %s MW", async capacityMw => {
    await caller().api.save(confirmed({ kind: "grid", capacityKind: "confirmed", capacityMw }));
    expect(rows.get(standardsRegister)![2]).toMatchObject({ capacityMw, capacityKind: "confirmed", status: "confirmed", reviewedBy: 5000 });
  });
  it("confirmed capacity requires an HTTPS source and meaningful decision", async () => {
    for (const override of [{ sourceUrl: null }, { decision: "OK" }, { status: "under_review" }])
      await expect(caller().api.save(confirmed({ kind: "grid", capacityKind: "confirmed", capacityMw: 100, ...override } as Partial<RegisterInput>))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("Strict bounded inputs and external reference validation", () => {
  it.each([
    { projectId: 0 }, { projectId: 1.5 }, { projectId: 2147483648 }, { id: -1 },
    { title: "  " }, { title: "x".repeat(256) }, { kind: "made_up" }, { status: "approved" }, { jurisdiction: "US" },
    { notes: "x".repeat(2001) }, { decision: "x".repeat(2001) }, { authority: "x".repeat(256) },
    { legalReference: "x".repeat(1001) }, { responsible: "x".repeat(256) },
    { dueAt: -1 }, { dueAt: 1.5 }, { nextReviewAt: Date.UTC(2101, 0, 1) },
    { linkedIsoIds: ["fabricated"] }, { linkedIsoIds: [STANDARD_CATALOG[0].id, STANDARD_CATALOG[0].id] },
    { linkedIsoIds: Array(101).fill(STANDARD_CATALOG[0].id) }, { dossierId: "fabricated" },
    { reviewedBy: 999 }, { reviewedAt: Date.now() }, { createdBy: 999 }, { updatedAt: new Date() }, { linkedIsoIdsJson: "[]" },
  ])("rejects invalid or forged metadata %j", async override => {
    await expect(caller().api.save({ ...input(), ...override } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it.each(["http://example.com", "https://user:pass@example.com", "https://localhost", "https://127.0.0.1", "https://10.0.0.1", "https://[::1]", "https://metadata.google.internal", "file:///tmp/report", "https://server", "https://example.com/" + "x".repeat(2048)])("rejects unsafe source %s without data work", async sourceUrl => {
    await expect(caller().api.save(input({ sourceUrl }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.llm).not.toHaveBeenCalled();
  });
  it("accepts omitted optional source/dossier as null for drafts", async () => {
    const { sourceUrl: _, dossierId: __, ...draft } = input();
    await caller().api.save(draft);
    expect(rows.get(standardsRegister)![2]).toMatchObject({ sourceUrl: null, dossierId: null });
  });
  it("workspace accepts only optional projectId", async () => {
    await expect(caller().api.workspace({ projectId: 1, allProjects: true } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().api.workspace({ projectId: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
