import { describe, expect, it } from "vitest";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import {
  roadmapDateTimestamp,
  roadmapDateInput,
  validStandardStart,
  standardsRoadmapItems,
  standardRoadmapRange,
  standardRoadmapPosition,
  standardRoadmapTarget,
  standardRoadmapTargetText,
  standardsRoadmapUIText,
} from "../shared/standards-roadmap";
import type {
  StandardAssessment,
  StandardEvidence,
  StandardPlan,
  StandardWorkspace,
} from "../shared/standards-types";

const NOW = Date.UTC(2026, 10, 4, 9);
const standard = {
  ...STANDARD_CATALOG[0],
  requirements: STANDARD_CATALOG[0].requirements.slice(0, 3),
};
function plan(overrides: Partial<StandardPlan> = {}): StandardPlan {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: standard.id,
    mode: "date",
    targetYear: null,
    targetAt: Date.UTC(2027, 5, 1),
    selected: true,
    mandatory: false,
    plannedStartAt: Date.UTC(2026, 9, 1),
    responsible: "QA",
    notes: null,
    startedAt: null,
    updatedBy: 1,
    updatedAt: new Date(NOW),
    ...overrides,
  };
}
function assessment(
  index: number,
  overrides: Partial<StandardAssessment> = {}
): StandardAssessment {
  return {
    projectId: null,
    scopeKey: "corporate",
    standardId: standard.id,
    requirementId: standard.requirements[index].id,
    status: "in_progress",
    checkedEvidenceJson: "[]",
    evidenceIdsJson: "[]",
    notes: null,
    gap: null,
    responsible: null,
    dueAt: null,
    justification: null,
    reviewedBy: null,
    reviewedAt: null,
    ...overrides,
  };
}
const evidence: StandardEvidence = {
  id: 10,
  projectId: null,
  scopeKey: "corporate",
  title: "Controlled source",
  familyKey: "context",
  sourceUrl: "https://example.org/evidence",
  sourceSystem: "SharePoint",
  version: "1",
  owner: "QA",
  validUntil: null,
  createdBy: 1,
};
function workspace(
  overrides: Partial<StandardWorkspace> = {}
): StandardWorkspace {
  return {
    scope: "corporate",
    canRead: true,
    catalog: [standard],
    projects: [],
    evidence: [],
    assessments: [],
    plans: [plan()],
    canPlan: true,
    canWrite: true,
    ...overrides,
  };
}
function verified(index: number): StandardAssessment {
  return assessment(index, {
    status: "verified",
    checkedEvidenceJson: JSON.stringify(
      standard.requirements[index].evidence.map((_, i) => i)
    ),
    evidenceIdsJson: "[10]",
    notes: "Human-reviewed valid controlled evidence.",
    reviewedBy: 1,
    reviewedAt: NOW - 1000,
  });
}

describe("corporate ISO roadmap derivation", () => {
  it("keeps all 15 catalogue standards selectable and counts only explicit choices", () => {
    const data = workspace({
      catalog: STANDARD_CATALOG,
      plans: [
        plan(),
        plan({
          id: 2,
          standardId: STANDARD_CATALOG[1].id,
          selected: false,
          mandatory: true,
        }),
        plan({
          id: 3,
          standardId: STANDARD_CATALOG[2].id,
          selected: undefined,
        }),
      ],
    });
    const items = standardsRoadmapItems(data, NOW);
    expect(items).toHaveLength(15);
    expect(items.filter(item => item.selected)).toHaveLength(1);
    expect(items[1].mandatory).toBe(false);
    expect(items[2].selected).toBe(false);
  });
  it("uses only real pending deadlines and retains undated checkpoints", () => {
    const early = Date.UTC(2027, 0, 3),
      late = Date.UTC(2027, 3, 1);
    const item = standardsRoadmapItems(
      workspace({
        assessments: [
          assessment(0, { dueAt: late }),
          assessment(1, { dueAt: early }),
        ],
      }),
      NOW
    )[0];
    expect(item.pending).toHaveLength(3);
    expect(item.dated.map(row => row.assessment!.dueAt)).toEqual([early, late]);
    expect(item.undated.map(row => row.requirement.id)).toEqual([
      standard.requirements[2].id,
    ]);
    expect(item.lastClosureDueAt).toBe(late);
    expect(item.readiness.percent).toBe(0);
  });
  it("never fabricates milestones, completion dates or an audit booking", () => {
    const item = standardsRoadmapItems(workspace({ plans: [] }), NOW)[0];
    expect(item.startAt).toBeNull();
    expect(item.target).toBeNull();
    expect(item.lastClosureDueAt).toBeNull();
    expect(item.dated).toEqual([]);
    expect(item.undated).toHaveLength(3);
    expect(standardRoadmapRange([item])).toBeNull();
    expect(item).not.toHaveProperty("certified");
  });
  it("preserves actual now-mode startedAt as a fallback and prefers the editable start", () => {
    const originalStart = Date.UTC(2025, 0, 1, 14, 30);
    const old = standardsRoadmapItems(
      workspace({
        plans: [
          plan({
            mode: "now",
            targetAt: null,
            plannedStartAt: null,
            startedAt: originalStart,
          }),
        ],
      }),
      NOW
    )[0];
    expect(old.startAt).toBe(originalStart);
    expect(old.startSource).toBe("actual");
    const editable = standardsRoadmapItems(
      workspace({
        plans: [
          plan({
            mode: "now",
            targetAt: null,
            plannedStartAt: Date.UTC(2024, 0, 1),
            startedAt: originalStart,
          }),
        ],
      }),
      NOW
    )[0];
    expect(editable.startAt).toBe(Date.UTC(2024, 0, 1));
    expect(editable.plan!.startedAt).toBe(originalStart);
    expect(editable.startSource).toBe("editable");
  });
  it("represents an annual goal as a labelled year range, not a fictitious exact appointment", () => {
    expect(
      standardRoadmapTarget(
        plan({ mode: "year", targetAt: null, targetYear: 2028 })
      )
    ).toEqual({
      precision: "year",
      year: 2028,
      from: Date.UTC(2028, 0, 1),
      to: Date.UTC(2028, 11, 31),
    });
    expect(
      standardRoadmapTarget(plan({ mode: "now", targetAt: null }))
    ).toBeNull();
    expect(
      standardRoadmapTarget(plan({ mode: "unscheduled", targetAt: null }))
    ).toBeNull();
  });
  it("rejects project metadata and project assessments, including wrong scope keys", () => {
    const item = standardsRoadmapItems(
      workspace({
        plans: [plan({ scopeKey: "project-2" as any })],
        assessments: [
          assessment(0, { projectId: 2, dueAt: NOW + 1000 }),
          assessment(1, { scopeKey: "project-2", dueAt: NOW + 2000 }),
        ],
      }),
      NOW
    )[0];
    expect(item.selected).toBe(false);
    expect(item.plan).toBeUndefined();
    expect(item.dated).toEqual([]);
    expect(item.readiness.percent).toBe(0);
  });
  it("never reads confidential plans or assessments when canRead is false", () => {
    const item = standardsRoadmapItems(
      workspace({
        canRead: false,
        assessments: [verified(0)],
        evidence: [evidence],
      }),
      NOW
    )[0];
    expect(item.plan).toBeUndefined();
    expect(item.startAt).toBeNull();
    expect(item.readiness.percent).toBe(0);
  });
  it("derives readiness conservatively and reopens stale human verifications", () => {
    const data = workspace({
      assessments: [verified(0), verified(1)],
      evidence: [evidence],
    });
    expect(standardsRoadmapItems(data, NOW)[0].readiness.percent).toBe(66);
    const stale = standardsRoadmapItems(
      { ...data, evidence: [{ ...evidence, validUntil: NOW - 1 }] },
      NOW
    )[0];
    expect(stale.readiness.percent).toBe(0);
    expect(stale.pending).toHaveLength(3);
    expect(stale.pending[0].needsReview).toBe(true);
  });
  it("does not count an unsupported verified status or project evidence", () => {
    const unsupported = { ...verified(0), reviewedBy: null };
    expect(
      standardsRoadmapItems(
        workspace({ assessments: [unsupported], evidence: [evidence] }),
        NOW
      )[0].readiness.percent
    ).toBe(0);
    expect(
      standardsRoadmapItems(
        workspace({
          assessments: [verified(0)],
          evidence: [{ ...evidence, projectId: 99 }],
        }),
        NOW
      )[0].readiness.percent
    ).toBe(0);
  });
  it("excludes justified N/A and verified checkpoints from the pending timeline", () => {
    const item = standardsRoadmapItems(
      workspace({
        assessments: [
          { ...verified(0), dueAt: NOW - 1000 },
          assessment(1, {
            status: "not_applicable",
            justification: "Not within our documented corporate scope.",
            dueAt: NOW - 1000,
          }),
        ],
        evidence: [evidence],
      }),
      NOW
    )[0];
    expect(item.pending.map(row => row.requirement.id)).toEqual([
      standard.requirements[2].id,
    ]);
    expect(item.readiness.percent).toBe(50);
    expect(item.dated).toEqual([]);
    expect(item.lastClosureDueAt).toBeNull();
  });
  it("does not claim readiness when all requirements are excluded", () => {
    const item = standardsRoadmapItems(
      workspace({
        assessments: standard.requirements.map((_, index) =>
          assessment(index, {
            status: "not_applicable",
            justification: "Documented and justified corporate exclusion.",
          })
        ),
      }),
      NOW
    )[0];
    expect(item.readiness.applicable).toBe(0);
    expect(item.readiness.percent).toBe(0);
    expect(item.pending).toEqual([]);
  });
  it("reports genuine overdue and schedule conflicts without manufacturing new deadlines", () => {
    const target = Date.UTC(2027, 5, 1);
    const item = standardsRoadmapItems(
      workspace({
        assessments: [
          assessment(0, { dueAt: Date.UTC(2026, 8, 1) }),
          assessment(1, { dueAt: target + 86_400_000 }),
          assessment(2, { dueAt: target + 86_400_000 - 1 }),
        ],
      }),
      NOW
    )[0];
    expect(item.beforeStart).toBe(1);
    expect(item.afterTarget).toBe(1);
    expect(item.readiness.overdue).toBe(1);
    expect(item.lastClosureDueAt).toBe(target + 86_400_000);
  });
  it("moves invalid deadlines to the undated queue rather than showing invalid dates", () => {
    for (const dueAt of [NaN, Infinity, -1, 1e18, 100.5]) {
      const item = standardsRoadmapItems(
        workspace({ assessments: [assessment(0, { dueAt })] }),
        NOW
      )[0];
      expect(item.dated).toEqual([]);
      expect(item.undated).toHaveLength(3);
    }
  });
  it("derives without mutating assessment, evidence or plan state", () => {
    const data = workspace({
      assessments: [assessment(0, { dueAt: NOW + 1000 })],
    });
    const before = structuredClone(data);
    standardsRoadmapItems(data, NOW);
    expect(data).toEqual(before);
  });
});

describe("roadmap dates, scale and local bilingual vocabulary", () => {
  it("parses valid UTC midnight dates from 2000 through 2100, including historical starts", () => {
    for (const value of ["2000-01-01", "2024-02-29", "2100-12-31"])
      expect(roadmapDateInput(roadmapDateTimestamp(value))).toBe(value);
    for (const value of [
      "1999-12-31",
      "2101-01-01",
      "2027-02-29",
      "2026-13-01",
      "",
      "2026-1-01",
    ])
      expect(roadmapDateTimestamp(value)).toBeNull();
    expect(validStandardStart(Date.UTC(2026, 0, 1, 1))).toBe(false);
    expect(roadmapDateInput(Infinity)).toBe("");
  });
  it("maps real timestamps proportionally and handles one-date scales", () => {
    expect(standardRoadmapPosition(50, { from: 0, to: 100 })).toBe(50);
    expect(standardRoadmapPosition(-1, { from: 0, to: 100 })).toBe(0);
    expect(standardRoadmapPosition(101, { from: 0, to: 100 })).toBe(100);
    expect(standardRoadmapPosition(1, { from: 1, to: 1 })).toBe(50);
  });
  it("has nonempty PT/EN labels and kind-specific goals without certification claims", () => {
    for (const value of Object.values(standardsRoadmapUIText)) {
      expect(value.pt.trim()).not.toBe("");
      expect(value.en.trim()).not.toBe("");
    }
    expect(
      standardRoadmapTargetText({ ...standard, kind: "guidance" }, "en")
    ).toBe("Guidance implementation goal");
    expect(
      standardRoadmapTargetText({ ...standard, kind: "verification" }, "pt")
    ).toBe("Meta de preparação para verificação");
    expect(
      standardRoadmapTargetText({ ...standard, kind: "technical" }, "en")
    ).toBe("Technical implementation goal");
  });
});
