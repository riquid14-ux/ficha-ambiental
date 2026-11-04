import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StandardRequirement } from "../shared/standards-types";
import {
  MAX_JOINT_ASSESSMENTS,
  standardsSynergyCandidates,
  type JointAssessmentInput,
  type JointAssessmentRecord,
} from "../shared/standards-synergy";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const mocks = vi.hoisted(() => ({ getDb: vi.fn(), audit: vi.fn() }));
vi.mock("./db", () => ({ getDb: mocks.getDb, insertAuditLog: mocks.audit }));
vi.mock("drizzle-orm", async importOriginal => ({
  ...(await importOriginal<typeof import("drizzle-orm")>()),
  eq: (column: any, value: any) => ({ column, value, op: "eq" }),
  isNull: (column: any) => ({ column, op: "null" }),
  and: (...conditions: any[]) => ({ conditions, op: "and" }),
}));
import {
  standardsAssessments,
  standardsEvidence,
  standardsScopes,
} from "../drizzle/schema";
import {
  persistStandardsJointAssessments,
  persistStandardsEvidence,
} from "./standards-data";
const source = STANDARD_CATALOG[0];
const requirement = source.requirements[0];
const target = standardsSynergyCandidates(
  STANDARD_CATALOG,
  source.id,
  requirement
)[0];
const rows = new Map<any, any[]>();
const operations: { kind: string; table: any; lock?: string }[] = [];
function matches(row: any, condition: any): boolean {
  if (!condition) return true;
  if (condition.op === "and")
    return condition.conditions.every((part: any) => matches(row, part));
  return condition.op === "null"
    ? row[condition.column.name] === null
    : row[condition.column.name] === condition.value;
}
function database() {
  let nextId = 100;
  const db: any = {
    select: (fields?: any) => ({
      from: (table: any) => {
        let condition: any, count: number | undefined, lock: string | undefined;
        const query: any = {
          where: (value: any) => {
            condition = value;
            return query;
          },
          limit: (value: number) => {
            count = value;
            return query;
          },
          for: (value: string) => {
            lock = value;
            return query;
          },
          then: (resolve: any, reject: any) => {
            operations.push({ kind: "select", table, lock });
            let result = (rows.get(table) || []).filter(row =>
              matches(row, condition)
            );
            if (count !== undefined) result = result.slice(0, count);
            return Promise.resolve(
              result.map(row =>
                fields
                  ? Object.fromEntries(
                      Object.entries(fields).map(([key, column]: any) => [
                        key,
                        row[column.name],
                      ])
                    )
                  : { ...row }
              )
            ).then(resolve, reject);
          },
        };
        return query;
      },
    }),
    insert: (table: any) => ({
      values: (value: any) => ({
        onDuplicateKeyUpdate: async ({ set }: any) => {
          operations.push({ kind: "insert", table });
          const existing = rows
            .get(table)!
            .find(
              row =>
                row.scopeKey === value.scopeKey &&
                row.standardId === value.standardId &&
                row.requirementId === value.requirementId
            );
          if (existing) Object.assign(existing, set);
          else rows.get(table)!.push({ id: nextId++, ...value });
        },
      }),
    }),
    update: (table: any) => ({
      set: (value: any) => ({
        where: async (condition: any) => {
          operations.push({ kind: "update", table });
          rows
            .get(table)!
            .filter(row => matches(row, condition))
            .forEach(row => Object.assign(row, value));
        },
      }),
    }),
    transaction: async (fn: any) => {
      const snapshot = new Map(
        Array.from(rows, ([table, values]) => [
          table,
          values.map(row => ({ ...row })),
        ])
      );
      try {
        return await fn(db);
      } catch (error) {
        snapshot.forEach((values, table) => rows.set(table, values));
        throw error;
      }
    },
  };
  return db;
}
function record(
  standardId = source.id,
  req = requirement
): JointAssessmentRecord {
  return {
    projectId: null,
    standardId,
    requirementId: req.id,
    status: "verified",
    checkedEvidence: req.evidence.map((_, index) => index),
    evidenceIds: [10],
    notes: `Independent human conclusion about ${standardId}.`,
    gap: null,
    responsible: null,
    dueAt: null,
    justification: null,
    humanConfirmed: true,
  };
}
function batch(): JointAssessmentInput {
  return {
    projectId: null,
    humanConfirmed: true,
    assessments: [record(), record(target.standard.id, target.requirement)],
  };
}
const actor = { id: 7, role: "admin", name: "Reviewer" };
beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  operations.length = 0;
  rows.set(standardsScopes, [{ scopeKey: "corporate" }]);
  rows.set(standardsAssessments, []);
  rows.set(standardsEvidence, [
    {
      id: 10,
      projectId: null,
      scopeKey: "corporate",
      title: "Shared original",
      familyKey: requirement.familyKey,
      sourceUrl: "https://example.org/original",
      sourceSystem: "SharePoint",
      version: "1",
      owner: "Reviewer",
      validUntil: null,
      createdBy: 7,
    },
  ]);
  mocks.getDb.mockResolvedValue(database());
  mocks.audit.mockResolvedValue(undefined);
});

describe("Cross-standard suggestions never claim clause equivalence", () => {
  it("keeps only other standards in the same family, without mutations", () => {
    const candidates = standardsSynergyCandidates(
      STANDARD_CATALOG,
      source.id,
      requirement
    );
    expect(candidates.length).toBeGreaterThan(0);
    expect(
      candidates.every(
        item =>
          item.standard.id !== source.id &&
          item.requirement.familyKey === requirement.familyKey
      )
    ).toBe(true);
    expect(candidates[0].requirement.clause).toBe(target.requirement.clause);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("marks only exact bilingual normalized wording as reusable, not semantic similarities", () => {
    const req: StandardRequirement = {
      ...requirement,
      evidence: [{ pt: "  Mapa  de ÂMBITO ", en: "Scope  Map" }],
    };
    const other = {
      ...target.standard,
      requirements: [
        {
          ...target.requirement,
          evidence: [
            { pt: "Mapa de âmbito", en: "scope map" },
            { pt: "Mapa do âmbito", en: "Scope map" },
            { pt: "Mapa de âmbito", en: "Boundary map" },
          ],
        },
      ],
    };
    const [candidate] = standardsSynergyCandidates(
      [source, other],
      source.id,
      req
    );
    expect(candidate.matchingEvidence).toEqual([
      { targetIndex: 0, sourceIndex: 0 },
    ]);
    expect(candidate.extraEvidence).toEqual([1, 2]);
  });
});
describe("Atomic corporate joint verification", () => {
  it.each(["admin", "dono_obra"])(
    "%s verifies both separately and locks the corporate parent once",
    async role => {
      const result = await persistStandardsJointAssessments(
        { ...actor, role },
        batch()
      );
      expect(result.assessmentIds).toHaveLength(2);
      expect(
        rows
          .get(standardsAssessments)!
          .every(
            row =>
              row.status === "verified" &&
              row.reviewedBy === actor.id &&
              row.scopeKey === "corporate" &&
              row.projectId === null
          )
      ).toBe(true);
      expect(
        new Set(rows.get(standardsAssessments)!.map(row => row.reviewedAt)).size
      ).toBe(1);
      expect(operations[0]).toEqual({
        kind: "select",
        table: standardsScopes,
        lock: "update",
      });
      expect(operations.filter(op => op.lock)).toHaveLength(1);
      expect(mocks.audit).toHaveBeenCalledTimes(3);
      const joint = mocks.audit.mock.calls.filter(
        call => call[2] === "standards_joint_assessments_saved"
      );
      expect(joint).toHaveLength(1);
      expect(JSON.parse(joint[0][6])).toMatchObject({
        batchId: result.batchId,
        changes: expect.any(Array),
      });
    }
  );
  it.each(["pm", "raa", "user", undefined])(
    "blocks %s actors before database access",
    async role => {
      await expect(
        persistStandardsJointAssessments({ ...actor, role }, batch())
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mocks.getDb).not.toHaveBeenCalled();
    }
  );
  it.each([
    "unknown",
    "duplicate",
    "same-standard",
    "wrong-family",
    "scope",
    "reviewer",
    "primary-unverified",
    "batch-unconfirmed",
    "target-unconfirmed",
    "missing-primary",
    "too-many",
  ])("rejects invalid batch metadata: %s", async mode => {
    const input: any = batch();
    if (mode === "unknown") input.assessments[1].requirementId = "fabricated";
    if (mode === "duplicate") input.assessments[1] = input.assessments[0];
    if (mode === "same-standard")
      input.assessments[1] = record(source.id, source.requirements[1]);
    if (mode === "wrong-family") {
      const req = target.standard.requirements.find(
        req => req.familyKey !== requirement.familyKey
      )!;
      input.assessments[1] = record(target.standard.id, req);
    }
    if (mode === "scope") input.assessments[1].scopeKey = "corporate";
    if (mode === "reviewer") input.assessments[1].reviewedBy = 999;
    if (mode === "primary-unverified")
      input.assessments[0].status = "under_review";
    if (mode === "batch-unconfirmed") input.humanConfirmed = false;
    if (mode === "target-unconfirmed")
      input.assessments[1].humanConfirmed = false;
    if (mode === "missing-primary") input.assessments.shift();
    if (mode === "too-many")
      input.assessments = Array.from(
        { length: MAX_JOINT_ASSESSMENTS + 1 },
        () => record()
      );
    await expect(
      persistStandardsJointAssessments(actor, input)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(rows.get(standardsAssessments)).toEqual([]);
  });
  it.each([
    "checklist",
    "notes",
    "source",
    "duplicates",
    "expiry",
    "legacy-source",
  ])("validates ALL targets before any write: %s", async mode => {
    const input = batch();
    if (mode === "checklist") input.assessments[1].checkedEvidence = [];
    if (mode === "notes") input.assessments[1].notes = "OK";
    if (mode === "source") input.assessments[1].evidenceIds = [999];
    if (mode === "duplicates") input.assessments[1].checkedEvidence.push(0);
    if (mode === "expiry")
      rows.get(standardsEvidence)![0].validUntil = Date.now() - 1;
    if (mode === "legacy-source") {
      rows
        .get(standardsEvidence)!
        .push({
          ...rows.get(standardsEvidence)![0],
          id: 20,
          projectId: 2,
          scopeKey: "project-2",
        });
      input.assessments[1].evidenceIds = [20];
    }
    await expect(
      persistStandardsJointAssessments(actor, input)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(operations.some(op => op.kind === "insert")).toBe(false);
    expect(rows.get(standardsAssessments)).toEqual([]);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it.each([1, 2, 3])(
    "audit failure #%s rolls back every business record",
    async failing => {
      mocks.audit.mockImplementation(async () => {
        if (mocks.audit.mock.calls.length === failing)
          throw new Error("Audit unavailable");
      });
      await expect(
        persistStandardsJointAssessments(actor, batch())
      ).rejects.toThrow("Audit unavailable");
      expect(rows.get(standardsAssessments)).toEqual([]);
    }
  );
  it("a shared document version edit reopens ALL linked standards", async () => {
    await persistStandardsJointAssessments(actor, batch());
    const { id, createdBy, scopeKey, ...input } =
      rows.get(standardsEvidence)![0];
    await persistStandardsEvidence(actor, { ...input, id, version: "2" });
    expect(rows.get(standardsAssessments)!.map(row => row.status)).toEqual([
      "under_review",
      "under_review",
    ]);
    expect(
      rows
        .get(standardsAssessments)!
        .every(row => row.reviewedBy === null && row.reviewedAt === null)
    ).toBe(true);
  });
});
