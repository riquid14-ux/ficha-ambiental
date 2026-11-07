import { describe, expect, it } from "vitest";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import type { StandardPlan } from "../shared/standards-types";
import type { CorporateStandardsWorkspace } from "./standards-corporate-types";
import {
  corporateStandardGroups,
  corporateStandardsUIText,
  hasCorporatePreparationPlan,
} from "../client/src/components/standards/standards-corporate-model";
const NOW = Date.UTC(2026, 10, 7, 10);
const first = STANDARD_CATALOG[0],
  second = STANDARD_CATALOG[1],
  third = STANDARD_CATALOG[2];
function plan(overrides: Partial<StandardPlan> = {}): StandardPlan {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: first.id,
    mode: "unscheduled",
    targetYear: null,
    targetAt: null,
    responsible: null,
    notes: null,
    startedAt: null,
    updatedBy: 1,
    updatedAt: new Date(NOW),
    ...overrides,
  };
}
function workspace(
  overrides: Partial<CorporateStandardsWorkspace> = {}
): CorporateStandardsWorkspace {
  return {
    catalog: [first, second, third],
    projects: [],
    assessments: [],
    evidence: [],
    plans: [],
    recommendations: [],
    canRead: true,
    canWrite: true,
    ...overrides,
  };
}
describe("corporate standards partition", () => {
  it("starts with possible standards only and never invents recommendations", () => {
    expect(corporateStandardGroups(workspace(), NOW)).toEqual({
      possible: [first, second, third],
      recommended: [],
      preparation: [],
    });
  });
  it("separates recommendation from selected/mandatory/goal-only drafts", () => {
    const value = workspace({
      recommendations: [{ standardId: first.id, recommended: true }],
      plans: [
        plan({
          selected: true,
          mandatory: true,
          mode: "year",
          targetYear: 2030,
        }),
      ],
    });
    expect(corporateStandardGroups(value, NOW)).toEqual({
      possible: [second, third],
      recommended: [first],
      preparation: [],
    });
  });
  it("promotes a saved plan with start even without recommended or selected flags and without readiness", () => {
    const value = workspace({
      plans: [plan({ selected: false, plannedStartAt: Date.UTC(2027, 0, 1) })],
    });
    expect(corporateStandardGroups(value, NOW)).toEqual({
      possible: [second, third],
      recommended: [],
      preparation: [first],
    });
    expect(value.assessments).toEqual([]);
    expect(value.evidence).toEqual([]);
  });
  it("preparation takes precedence without clearing the independent recommendation", () => {
    const value = workspace({
      recommendations: [{ standardId: first.id, recommended: true }],
      plans: [plan({ plannedStartAt: Date.UTC(2024, 0, 1) })],
    });
    expect(corporateStandardGroups(value, NOW).preparation).toEqual([first]);
    expect(corporateStandardGroups(value, NOW).recommended).toEqual([]);
    value.plans = [];
    expect(corporateStandardGroups(value, NOW).recommended).toEqual([first]);
  });
  it("accepts the existing server-recorded now start but not a future fabricated start", () => {
    expect(
      hasCorporatePreparationPlan(plan({ mode: "now", startedAt: NOW }), NOW)
    ).toBe(true);
    expect(
      hasCorporatePreparationPlan(
        plan({ mode: "now", startedAt: NOW + 1 }),
        NOW
      )
    ).toBe(false);
  });
  it.each([NaN, Infinity, NOW, Date.UTC(1999, 0, 1), Date.UTC(2101, 0, 1)])(
    "rejects invalid date %s",
    plannedStartAt => {
      expect(hasCorporatePreparationPlan(plan({ plannedStartAt }), NOW)).toBe(
        false
      );
    }
  );
  it("does not promote non-corporate or denied data", () => {
    expect(
      hasCorporatePreparationPlan(
        plan({
          scopeKey: "project-1",
          plannedStartAt: Date.UTC(2027, 0, 1),
        } as any),
        NOW
      )
    ).toBe(false);
    const value = workspace({
      canRead: false,
      plans: [plan({ plannedStartAt: Date.UTC(2027, 0, 1) })],
      recommendations: [{ standardId: first.id, recommended: true }],
    });
    expect(corporateStandardGroups(value, NOW)).toEqual({
      possible: [first, second, third],
      recommended: [],
      preparation: [],
    });
  });
  it("has explicit PT-PT and EN vocabulary for every new label", () => {
    Object.values(corporateStandardsUIText).forEach(pair => {
      expect(pair.pt.trim()).not.toBe("");
      expect(pair.en.trim()).not.toBe("");
    });
  });
});
