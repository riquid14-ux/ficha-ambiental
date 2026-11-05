import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { controlDecisionData, controlNextStep, controlText } from "../client/src/lib/reporting-control-text";
import { controlWeeks, type ControlMetric, type ControlTask } from "../shared/reporting-control";

const weeks = controlWeeks(2026, 11);
const task = (overrides: Partial<ControlTask> = {}): ControlTask => ({
  id: "1:2:weekly_gc:2026-W45", projectId: 1, projectCode: "SIN02", companyId: 2,
  companyName: "Empresa A", ownerId: 3, ownerName: "Responsável", kind: "weekly_gc",
  label: "GC", period: weeks[0].key, weekKey: weeks[0].key,
  dueAt: 100, graceUntil: 120, submittedAt: null, collectionAt: null, status: "missing",
  deliveredCount: 0, expectedCount: 1, approvedCount: 0, lateDelivery: false,
  sourceId: null, sourcePath: "/ficha", reason: "internal_default", ...overrides,
});
const metric = (value: string | null, historicalSnapshot = false): ControlMetric => ({
  projectId: 1, projectCode: "SIN02", companyId: 2, companyName: "Empresa A", submissionId: 1,
  weekKey: weeks[0].key, metricId: 1, name: "Consumo", nameEn: null, value,
  unit: "m3", recordedAt: 50, historicalSnapshot,
});

describe("reporting control decision indicators", () => {
  it("excludes future, no-work and unconfigured rows from expected coverage", () => {
    const result = controlDecisionData([
      task(), task({ id: "future", status: "upcoming" }),
      task({ id: "no-work", reason: "no_work", status: "not_expected", expectedCount: 0 }),
      task({ id: "unconfigured", kind: "waste", reason: "unconfigured", status: "not_expected", expectedCount: 0 }),
      task({ id: "record", kind: "waste", reason: "recorded", status: "delivered", expectedCount: 0, deliveredCount: 1 }),
    ], weeks, []);
    expect(result.expected).toBe(1);
    expect(result.delivered).toBe(0);
    expect(result.future).toBe(1);
    expect(result.unconfigured).toBe(1);
  });
  it("counts pending review as received but never as closed", () => {
    const result = controlDecisionData([
      task({ status: "pending_review", deliveredCount: 1, submittedAt: 90 }),
      task({ id: "final", kind: "monthly_inspection", weekKey: null, status: "delivered", deliveredCount: 1, submittedAt: 110 }),
    ], weeks, []);
    expect(result.delivered).toBe(2);
    expect(result.closed).toBe(1);
    expect(result.actions).toBe(1);
  });
  it("uses actual delivery and inclusive grace deadline; excludes unassessable samples", () => {
    const result = controlDecisionData([
      task({ id: "exact", status: "delivered", deliveredCount: 1, submittedAt: 120 }),
      task({ id: "late", status: "delivered", deliveredCount: 1, submittedAt: 121 }),
      task({ id: "no-date", status: "delivered", deliveredCount: 1 }),
      task({ id: "many", status: "delivered", deliveredCount: 4, expectedCount: 3, submittedAt: 99 }),
      task({ id: "no-deadline", status: "delivered", deliveredCount: 1, submittedAt: 100, graceUntil: null }),
    ], weeks, []);
    expect(result.timed).toBe(2);
    expect(result.onTime).toBe(1);
    expect(result.delivered).toBe(7);
    expect(controlDecisionData([], weeks, []).timed).toBe(0);
  });
  it("keeps company coverage separated by project and orders action backlog first", () => {
    const result = controlDecisionData([
      task({ status: "delivered", deliveredCount: 1 }),
      task({ id: "project2", projectId: 4, projectCode: "SIN03" }),
    ], weeks, []);
    expect(result.companies).toHaveLength(2);
    expect(result.companies[0].projectId).toBe(4);
    expect(result.companies[0].actions).toBe(1);
  });
  it("keeps weekly comparisons exact and future planning separate", () => {
    const result = controlDecisionData([
      task({ status: "delivered", deliveredCount: 1 }),
      task({ id: "kpi", kind: "weekly_kpi" }),
      task({ id: "future", period: weeks[1].key, weekKey: weeks[1].key, status: "upcoming" }),
      task({ id: "monthly", kind: "monthly_inspection", weekKey: null }),
    ], weeks, []);
    expect(result.weeks[0]).toMatchObject({ expected: 2, delivered: 1, future: 0 });
    expect(result.weeks[1]).toMatchObject({ expected: 0, delivered: 0, future: 1 });
    expect(result.expected).toBe(3);
  });
  it("validates numeric values without turning blanks, hex or text into measurements", () => {
    const result = controlDecisionData([], weeks, [metric("0", true), metric("12,4"), metric("-1.2"), metric(null), metric(""), metric("0x10"), metric("12 tonnes"), metric("Infinity")]);
    expect(result.numericMetrics).toBe(3);
    expect(result.auditedMetrics).toBe(1);
    expect(result.metricCount).toBe(8);
  });
  it("returns actionable PT/EN next steps without inferring an overdue unconfigured requirement", () => {
    expect(controlNextStep(task({ reason: "unconfigured" }))).toBe("nextConfigure");
    expect(controlNextStep(task({ status: "late" }))).toBe("nextLate");
    expect(controlNextStep(task({ status: "pending_review" }))).toBe("nextReview");
    expect(controlText("pt", "coverageHint")).toContain("Não é um indicador");
    expect(controlText("en", "leedScheduleHint")).toContain("not linked");
  });
});

describe("decision room integration boundaries", () => {
  const page = readFileSync(new URL("../client/src/pages/ReportingControl.tsx", import.meta.url), "utf8");
  const source = readFileSync(new URL("./reporting-control-data.ts", import.meta.url), "utf8");
  it("preserves scoped Admin queries, filtered CSV, source actions and no browser persistence", () => {
    expect(page).toContain('user?.role === "admin"');
    expect(page).toContain("trpc.leedSiteReports.list.useQuery(input");
    expect(page).toContain("const input = useMemo(() => ({ projectId })");
    expect(page).toContain("controlTasksCsv(listTasks)");
    expect(page).toContain("controlNextStep(task)");
    expect(page).not.toMatch(/localStorage|sessionStorage|Math\.random/);
  });
  it("does not expose current LEED completeness as a historical snapshot", () => {
    expect(page).toContain('current ? `${totals.assessed} / ${totals.items}` : "—"');
    expect(page).toContain("report.createdAt <= asOf");
    expect(page).toContain("report.finalizedAt <= asOf");
    expect(page).toContain("leedScheduleHint");
  });
  it("keeps manually created events of future months out of overdue/current coverage", () => {
    expect(source).toMatch(/monthStart > input\.asOf\s*\? "upcoming"/);
  });
});
