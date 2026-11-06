import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { selectControlMetricContributions } from "./control-metric-contributions";

type Submission = Parameters<
  typeof selectControlMetricContributions
>[0][number];
type Change = Parameters<typeof selectControlMetricContributions>[1][number];
const asOf = Date.UTC(2026, 10, 30);
function submission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: 1,
    projectId: 2,
    companyId: 3,
    weekYear: 2026,
    weekNumber: 45,
    status: "submitted",
    deliveredAt: asOf - 100,
    updatedAt: new Date(asOf - 100),
    ...overrides,
  };
}
function change(overrides: Partial<Change> = {}): Change {
  return {
    id: 1,
    submissionId: 1,
    action: "submitted",
    createdAt: new Date(asOf - 100),
    changedValues: JSON.stringify({ current: [{ metricId: 18, value: "10" }] }),
    ...overrides,
  };
}
const ids = (rows: ReturnType<typeof selectControlMetricContributions>) =>
  rows.map(row => row.submission.id);

describe("control metric contributions · weekly selection", () => {
  it("retains every week and distinct project/company/ISO year without mutating inputs", () => {
    const rows = [
      submission(),
      submission({ id: 2, weekNumber: 46 }),
      submission({ id: 3, weekNumber: 47 }),
      submission({ id: 4, projectId: 8 }),
      submission({ id: 5, companyId: 9 }),
      submission({ id: 6, weekYear: 2025 }),
      submission({ id: 7 }),
    ];
    const before = structuredClone(rows);
    expect(ids(selectControlMetricContributions(rows, [], [], asOf))).toEqual([
      7, 2, 3, 4, 5, 6,
    ]);
    expect(rows).toEqual(before);
  });

  it("chooses latest delivered timestamp then highest submission ID within a duplicate week", () => {
    const rows = [
      submission({ id: 20, deliveredAt: asOf - 200 }),
      submission({ id: 2, deliveredAt: asOf - 50 }),
      submission({ id: 3, deliveredAt: asOf - 50 }),
    ];
    expect(ids(selectControlMetricContributions(rows, [], [], asOf))).toEqual([
      3,
    ]);
    expect(
      ids(selectControlMetricContributions([...rows].reverse(), [], [], asOf))
    ).toEqual([3]);
  });

  it("ranks duplicate submissions by latest eligible audit timestamp and audit ID ties", () => {
    const rows = [submission(), submission({ id: 2, deliveredAt: asOf - 20 })];
    const changes = [
      change({
        id: 8,
        action: "corrected",
        createdAt: new Date(asOf - 1),
        changedValues: '{"current":[{"metricId":18,"value":"0"}]}',
      }),
      change({ id: 20, submissionId: 2, createdAt: new Date(asOf - 20) }),
      change({ id: 3, action: "imported", createdAt: new Date(asOf - 1) }),
      change({
        id: 99,
        submissionId: 2,
        action: "corrected",
        createdAt: new Date(asOf + 1),
      }),
    ];
    const result = selectControlMetricContributions(rows, changes, [], asOf);
    expect(ids(result)).toEqual([1]);
    expect(result[0]).toMatchObject({
      recordedAt: asOf - 1,
      historicalSnapshot: true,
      values: [{ metricId: 18, value: "0" }],
    });
    expect(
      selectControlMetricContributions(rows, [...changes].reverse(), [], asOf)
    ).toEqual(result);
  });

  it("excludes drafts, missing/future delivery and includes delivery exactly at the cutoff", () => {
    const rows = [
      submission({ id: 1, status: "draft" }),
      submission({ id: 2, status: null }),
      submission({ id: 3, deliveredAt: null }),
      submission({ id: 4, deliveredAt: asOf + 1 }),
      submission({ id: 5, deliveredAt: asOf, updatedAt: new Date(asOf) }),
    ];
    expect(
      ids(selectControlMetricContributions(rows, [change()], [], asOf))
    ).toEqual([5]);
  });

  it("retains partial deliveries without fabricating status or dropping their other weeks", () => {
    const rows = [
      submission({ status: "partial" }),
      submission({ id: 2, status: "partial", weekNumber: 46 }),
    ];
    const values = [{ submissionId: 1, metricId: 18, value: "12,5" }];
    const result = selectControlMetricContributions(rows, [], values, asOf);
    expect(ids(result)).toEqual([1, 2]);
    expect(result[0].submission.status).toBe("partial");
    expect(result[0].values).toEqual(values);
  });

  it("uses changedValues.current at cutoff despite later edits and ignores future/draft audits", () => {
    const rows = [submission({ updatedAt: new Date(asOf + 1) })];
    const changes = [
      change({
        createdAt: new Date(asOf),
        changedValues:
          '{"previous":[{"metricId":18,"value":"999"}],"current":[{"metricId":18,"value":"7"}]}',
      }),
      change({ id: 2, action: "corrected", createdAt: new Date(asOf + 1) }),
      change({ id: 3, action: "draft", createdAt: new Date(asOf) }),
    ];
    expect(
      selectControlMetricContributions(
        rows,
        changes,
        [{ submissionId: 1, metricId: 18, value: "999" }],
        asOf
      )[0]
    ).toMatchObject({
      values: [{ metricId: 18, value: "7" }],
      recordedAt: asOf,
      historicalSnapshot: true,
    });
  });

  it("falls back only to records updated by cutoff and returns no future values for malformed/missing snapshots", () => {
    const stored = [{ submissionId: 1, metricId: 18, value: "42" }];
    for (const changes of [
      [],
      [change({ changedValues: "invalid JSON" })],
      [change({ changedValues: '{"previous":[]}' })],
    ]) {
      expect(
        selectControlMetricContributions(
          [submission({ updatedAt: new Date(asOf) })],
          changes,
          stored,
          asOf
        )[0]
      ).toMatchObject({ values: stored, historicalSnapshot: false });
      for (const updatedAt of [new Date(asOf + 1), null])
        expect(
          selectControlMetricContributions(
            [submission({ updatedAt })],
            changes,
            stored,
            asOf
          )[0]
        ).toMatchObject({ values: [], historicalSnapshot: false });
    }
    expect(
      selectControlMetricContributions(
        [submission({ updatedAt: new Date(asOf + 1) })],
        [change({ createdAt: new Date(asOf + 1) })],
        stored,
        asOf
      )[0].values
    ).toEqual([]);
  });

  it("preserves zero/null/empty/raw values and an explicitly empty snapshot without aggregation", () => {
    const raw = [
      { metricId: 18, value: "0" },
      { metricId: 19, value: null },
      { metricId: 20, value: "" },
      { metricId: 21, value: "-12,50" },
    ];
    const stored = raw.map(value => ({ ...value, submissionId: 1 }));
    expect(
      selectControlMetricContributions([submission()], [], stored, asOf)[0]
        .values
    ).toEqual(stored);
    expect(
      selectControlMetricContributions(
        [submission()],
        [change({ changedValues: JSON.stringify({ current: raw }) })],
        stored,
        asOf
      )[0].values
    ).toEqual(raw);
    expect(
      selectControlMetricContributions(
        [submission()],
        [change({ changedValues: '{"current":[]}' })],
        stored,
        asOf
      )[0]
    ).toMatchObject({ values: [], historicalSnapshot: true });
  });
});

describe("control metric contributions · existing workspace connection", () => {
  it("connects weekly helper to metrics and keeps selected-week/cutoff filters and source bounds", () => {
    const source = readFileSync("server/reporting-control-data.ts", "utf8");
    expect(source).toContain(
      'import { selectControlMetricContributions } from "./control-metric-contributions"'
    );
    expect(source).toMatch(
      /selectControlMetricContributions\(\s*kpis,\s*changeRows,\s*values,\s*input\.asOf/
    );
    expect(source).toContain("contribution.values");
    expect(source).toContain(
      "historicalSnapshot: contribution.historicalSnapshot"
    );
    expect(source).toContain(
      "where(and(inArray(kpiSubmissions.projectId, ids), weekWhere))"
    );
    expect(source).toContain(
      "lte(kpiSubmissionChanges.createdAt, new Date(input.asOf))"
    );
    expect(source).toContain("export const CONTROL_SOURCE_LIMIT = 4000");
    expect(source).toContain(
      'assertWithinLimit(metricRows, "KPI metrics", 200)'
    );
    expect(source).toContain(".limit(201)");
  });
});
