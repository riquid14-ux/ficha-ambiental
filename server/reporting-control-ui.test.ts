import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  controlText,
  controlKindText,
  controlStatusText,
} from "../client/src/lib/reporting-control-text";
import {
  REPORTING_KINDS,
  REPORTING_STATUSES,
} from "../shared/reporting-control";
import {
  assertWithinLimit,
  CONTROL_PROJECT_PAGE_SIZE,
  CONTROL_SOURCE_LIMIT,
} from "./reporting-control-data";
const page = readFileSync(
  new URL("../client/src/pages/ReportingControl.tsx", import.meta.url),
  "utf8"
);
describe("reporting control integrated UI contract", () => {
  it("uses Admin-only query and real deadline/event mutation hooks", () => {
    expect(page).toContain('user?.role === "admin"');
    for (const endpoint of [
      "workspace",
      "saveRequirement",
      "saveDefaults",
      "saveEvent",
      "deleteRequirement",
      "event",
    ])
      expect(page).toContain(`trpc.reportingControl.${endpoint}`);
  });
  it("supports real source navigation with project context before routing", () => {
    expect(page).toContain("setActiveProjectId(task.projectId)");
    expect(page).toContain("task.sourcePath");
    expect(page).toMatch(/setEventEditor\(\{\s*id: task\.sourceId!/);
  });
  it("defaults future rows off and retains the weekly period columns", () => {
    expect(page).toContain("useState(false)");
    expect(page).toContain('includeFuture || task.status !== "upcoming"');
    expect(page).toContain("data.weeks.map");
    expect(page).toContain("controlTasksCsv(listTasks)");
  });
  it("prioritizes action rows with independent matrix and metric views", () => {
    expect(page).toMatch(/useState<\s*"action"[\s\S]*?>\("action"\)/);
    expect(page.replace(/\s+/g, "")).toContain(
      '["missing","late","draft","pending_review"].includes(task.status)'
    );
    expect(page).toContain('view === "matrix"');
    expect(page).toContain('view === "metrics"');
    expect(page).toContain('view === "tasks"');
    expect(page).toContain('setQuickFilter("none")');
    expect(page).toContain("disabled={query.isFetching}");
  });
  it("opens cell details and reuses the real requirement editor without fabricated dates", () => {
    expect(page).toContain("onClick={() => setSelectedTask(task)}");
    expect(page).toContain("selectedTask.period");
    expect(page).toContain("selectedTask.dueAt");
    expect(page).toContain("selectedTask.ownerName");
    expect(page).toContain("setRuleEditor(rule)");
    expect(page).toContain(
      'prefill && !initial ? "" : dateValue(form.startAt)'
    );
    expect(page).toContain('due: ""');
    expect(page).not.toMatch(/\bfetch\(/);
  });
  it("provides PT/EN kind, status and editor labels independent of global dictionary", () => {
    for (const language of ["pt", "en"] as const) {
      for (const kind of REPORTING_KINDS)
        expect(controlKindText(language, kind)).not.toBe(kind);
      for (const status of REPORTING_STATUSES)
        expect(controlStatusText(language, status)).not.toBe(status);
      for (const key of [
        "title",
        "owner",
        "deadline",
        "newEvent",
        "configure",
        "saved",
        "planned",
        "includeFuture",
        "needsAction",
        "clearFilters",
        "refresh",
        "configureTask",
        "matrixView",
        "details",
        "legend",
      ] as const)
        expect(controlText(language, key)).toBeTruthy();
    }
    expect(controlText("pt", "title")).not.toBe(controlText("en", "title"));
  });
});
describe("reporting control bounded data", () => {
  it("caps global pages and source queries without silent truncation", () => {
    expect(CONTROL_PROJECT_PAGE_SIZE).toBe(12);
    expect(CONTROL_SOURCE_LIMIT).toBe(4000);
    const rows = Array.from({ length: CONTROL_SOURCE_LIMIT }, (_, id) => ({
      id,
    }));
    expect(assertWithinLimit(rows, "source")).toBe(rows);
    expect(() => assertWithinLimit([...rows, { id: 5000 }], "source")).toThrow(
      "limit exceeded"
    );
  });
  it("all workspace source reads scope project and selected month, and cap results", () => {
    const source = readFileSync(
      new URL("./reporting-control-data.ts", import.meta.url),
      "utf8"
    );
    expect(source).toContain("gt(projects.id, input.projectCursor ?? 0)");
    expect(source).toContain("limit(CONTROL_PROJECT_PAGE_SIZE + 1)");
    for (const table of [
      "weeklySubmissions",
      "kpiSubmissions",
      "wasteEgars",
      "monthlyInspectionReports",
      "reportingRequirements",
    ])
      expect(source).toContain(`inArray(${table}.projectId, ids)`);
    expect(source).toContain("gte(wasteEgars.createdAt, new Date(monthStart))");
    expect(source).not.toContain("gte(wasteEgars.date");
  });
});
