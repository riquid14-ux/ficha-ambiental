import { describe, expect, it } from "vitest";
import {
  CONTROL_DEFAULTS,
  DAY_MS,
  classifyControlStatus,
  controlTasksCsv,
  controlWeeks,
  isoWeekAt,
  monthlyDueAt,
  safeCsvCell,
  weeklyDueAt,
  type ControlRequirement,
} from "../shared/reporting-control";
import {
  buildControlTasks,
  companyActiveInWeek,
  parseControlDefaults,
  type ControlSources,
} from "./reporting-control-helpers";
const ms = (day: string) => Date.parse(`${day}T12:00:00Z`);
function source(overrides: Partial<ControlSources> = {}): ControlSources {
  return {
    projects: [
      {
        id: 1,
        code: "P1",
        name: "Project",
        active: 1,
        enabledModules: '["ficha","kpi","residuos"]',
        createdAt: new Date("2026-01-01"),
        description: null,
        workflowDescription: null,
        updatedAt: new Date(),
      },
    ],
    companies: [
      {
        id: 10,
        shortName: "EE",
        name: "Contractor",
        companyType: "ee",
        active: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        logoUrl: null,
      },
    ],
    assignments: [
      {
        id: 1,
        projectId: 1,
        companyId: 10,
        startWeek: 45,
        startYear: 2026,
        endWeek: 48,
        endYear: 2026,
        bufferWeeks: 4,
        createdAt: new Date("2026-10-01"),
      },
    ],
    noWork: [],
    weekly: [],
    kpi: [],
    monthly: [],
    waste: [],
    requirements: [],
    partnerKpiCompanyIds: new Set(),
    ownerNames: new Map(),
    events: [],
    ...overrides,
  };
}
function build(
  data = source(),
  asOf = ms("2026-11-30"),
  year = 2026,
  month = 11
) {
  return buildControlTasks(data, {
    year,
    month,
    asOf,
    defaults: CONTROL_DEFAULTS,
  });
}
function weekly(status = "submitted", fields = {}) {
  return {
    id: 51,
    projectId: 1,
    companyId: 10,
    weekNumber: 45,
    weekYear: 2026,
    weekStartDate: "2026-11-02",
    weekEndDate: "2026-11-08",
    status,
    submittedAt: ms("2026-11-09"),
    createdAt: new Date("2026-11-02"),
    updatedAt: new Date("2026-11-09"),
    reviewedAt: null,
    ...fields,
  } as any;
}
function rule(fields: Partial<ControlRequirement> = {}): ControlRequirement {
  return {
    id: 1,
    projectId: 1,
    kind: "waste",
    companyId: null,
    ownerId: null,
    label: "Waste reporting",
    active: true,
    dueDay: 10,
    graceDays: 0,
    cadence: "monthly",
    startAt: ms("2026-11-01"),
    endAt: null,
    expectedCount: 2,
    ...fields,
  };
}
describe("reporting control UTC scheduling", () => {
  it("groups by ISO Monday month including ISO year crossing", () => {
    expect(controlWeeks(2026, 11).map(week => week.key)).toEqual([
      "2026-W45",
      "2026-W46",
      "2026-W47",
      "2026-W48",
      "2026-W49",
    ]);
    expect(controlWeeks(2024, 12).at(-1)?.key).toBe("2025-W01");
    expect(controlWeeks(2025, 1)[0].key).toBe("2025-W02");
    expect(isoWeekAt(ms("2025-01-01")).key).toBe("2025-W01");
  });
  it("default weekly due date is following Monday end-of-day UTC", () => {
    expect(
      new Date(weeklyDueAt(controlWeeks(2026, 11)[0], 1)).toISOString()
    ).toBe("2026-11-09T23:59:59.999Z");
  });
  it("clamps next-month day 31 in leap and non-leap February", () => {
    expect(new Date(monthlyDueAt(2024, 1, 31)).toISOString()).toBe(
      "2024-02-29T23:59:59.999Z"
    );
    expect(new Date(monthlyDueAt(2025, 1, 31)).toISOString()).toBe(
      "2025-02-28T23:59:59.999Z"
    );
    expect(new Date(monthlyDueAt(2026, 12, 10)).toISOString()).toBe(
      "2027-01-10T23:59:59.999Z"
    );
  });
  it("keeps grace inclusive and delivery separate from approval", () => {
    const base = {
      expected: true,
      dueAt: 10 * DAY_MS,
      graceDays: 2,
      asOf: 12 * DAY_MS,
      deliveredCount: 0,
      expectedCount: 1,
      pendingReview: false,
      draft: false,
      periodStarted: true,
    };
    expect(classifyControlStatus(base)).toBe("missing");
    expect(classifyControlStatus({ ...base, asOf: base.asOf + 1 })).toBe(
      "late"
    );
    expect(
      classifyControlStatus({ ...base, deliveredCount: 1, pendingReview: true })
    ).toBe("pending_review");
    expect(classifyControlStatus({ ...base, draft: true })).toBe("draft");
    expect(classifyControlStatus({ ...base, expected: false })).toBe(
      "not_expected"
    );
    expect(classifyControlStatus({ ...base, periodStarted: false })).toBe(
      "upcoming"
    );
  });
  it("accepts safe settings and falls back on corrupted settings", () => {
    expect(
      parseControlDefaults(
        '{"weeklyGcDueDay":9,"monthlyDueDay":31,"graceDays":-1}'
      )
    ).toEqual({ ...CONTROL_DEFAULTS, monthlyDueDay: 31 });
    expect(parseControlDefaults("corrupt")).toEqual(CONTROL_DEFAULTS);
  });
});
describe("reporting control actual delivery and eligibility", () => {
  it("excludes future periods from as-of totals but retains planned matrix slots", () => {
    const data = source();
    data.assignments[0].endWeek = 49;
    const result = build(data, ms("2026-11-04"));
    expect(result.summary.expected).toBe(3);
    expect(result.summary.upcoming).toBe(8);
    expect(
      result.tasks.filter(task => task.status === "upcoming")
    ).toHaveLength(8);
    expect(result.summary.delivered).toBe(0);
  });
  it("excludes inactive periods and access buffers from obligations", () => {
    const data = source();
    expect(
      companyActiveInWeek(
        data.assignments[0],
        controlWeeks(2026, 11)[4].startAt,
        controlWeeks(2026, 11)[4].endAt
      )
    ).toBe(false);
    const result = build(data);
    expect(
      result.tasks.find(
        task => task.kind === "weekly_gc" && task.weekKey === "2026-W49"
      )?.status
    ).toBe("not_expected");
  });
  it("deducts no-work weeks for GC and KPI", () => {
    const result = build(
      source({
        noWork: [{ projectId: 1, weekYear: 2026, weekNumber: 46 } as any],
      })
    );
    expect(
      result.tasks
        .filter(task => task.weekKey === "2026-W46")
        .map(task => task.expectedCount)
    ).toEqual([0, 0]);
  });
  it("draft and deleted GC never count as delivered", () => {
    const result = build(
      source({ weekly: [weekly("draft"), weekly("deleted", { id: 52 })] })
    );
    expect(
      result.tasks.find(
        task => task.kind === "weekly_gc" && task.weekKey === "2026-W45"
      )?.deliveredCount
    ).toBe(0);
  });
  it("submitted/review GC delivers but approval counts only after review date", () => {
    const result = build(
      source({
        weekly: [weekly("approved", { reviewedAt: ms("2026-11-20") })],
      }),
      ms("2026-11-10")
    );
    const task = result.tasks.find(
      task => task.kind === "weekly_gc" && task.weekKey === "2026-W45"
    )!;
    expect(task.deliveredCount).toBe(1);
    expect(task.approvedCount).toBe(0);
    expect(task.status).toBe("pending_review");
  });
  it("does not include future submissions as of the selected date", () => {
    const result = build(source({ weekly: [weekly()] }), ms("2026-11-05"));
    expect(
      result.tasks.find(
        task => task.kind === "weekly_gc" && task.weekKey === "2026-W45"
      )?.deliveredCount
    ).toBe(0);
  });
  it("uses company-specific override and flags late delivery", () => {
    const result = build(
      source({
        weekly: [weekly("submitted", { submittedAt: ms("2026-11-11") })],
        requirements: [
          rule({
            id: 1,
            kind: "weekly_gc",
            cadence: "weekly",
            dueDay: 7,
            expectedCount: 1,
          }),
          rule({
            id: 2,
            kind: "weekly_gc",
            cadence: "weekly",
            companyId: 10,
            dueDay: 1,
            expectedCount: 1,
          }),
        ],
      })
    );
    const task = result.tasks.find(
      task => task.kind === "weekly_gc" && task.weekKey === "2026-W45"
    )!;
    expect(task.status).toBe("pending_review");
    expect(task.lateDelivery).toBe(true);
    expect(new Date(task.dueAt!).getUTCDate()).toBe(9);
  });
  it("EEP allowed KPI partial is delivered, never expected for GC", () => {
    const data = source();
    data.companies[0].companyType = "ee_partner";
    data.partnerKpiCompanyIds.add(10);
    data.kpi = [
      {
        id: 5,
        companyId: 10,
        projectId: 1,
        weekYear: 2026,
        weekNumber: 45,
        status: "partial",
        createdAt: new Date("2026-11-02"),
        updatedAt: new Date("2026-11-09"),
        deliveredAt: ms("2026-11-09"),
      } as any,
    ];
    const result = build(data);
    expect(result.tasks.some(task => task.kind === "weekly_gc")).toBe(false);
    expect(
      result.tasks.find(
        task => task.kind === "weekly_kpi" && task.weekKey === "2026-W45"
      )?.status
    ).toBe("delivered");
    data.partnerKpiCompanyIds.clear();
    expect(build(data).tasks.some(task => task.kind === "weekly_kpi")).toBe(
      false
    );
  });
  it("KPI draft and future submission audit never deliver", () => {
    for (const status of ["draft", "submitted"]) {
      const data = source({
        kpi: [
          {
            id: 5,
            companyId: 10,
            projectId: 1,
            weekYear: 2026,
            weekNumber: 45,
            status,
            createdAt: new Date("2026-11-02"),
            updatedAt: new Date("2026-11-20"),
            deliveredAt: ms("2026-11-20"),
          } as any,
        ],
      });
      expect(
        build(data, ms("2026-11-10")).tasks.find(
          task => task.kind === "weekly_kpi" && task.weekKey === "2026-W45"
        )?.deliveredCount
      ).toBe(0);
    }
  });
  it("shows enabled monthly slot, but never infers past months without a rule", () => {
    expect(
      build().tasks.find(task => task.kind === "monthly_inspection")
        ?.expectedCount
    ).toBe(1);
    expect(
      build(source(), ms("2026-10-30"), 2026, 10).tasks.find(
        task => task.kind === "monthly_inspection"
      )?.expectedCount
    ).toBe(0);
  });
  it("monthly finalized revision is delivered independently of GC", () => {
    const report = {
      id: 6,
      projectId: 1,
      year: 2026,
      month: 11,
      createdAt: ms("2026-11-01"),
      updatedAt: ms("2026-11-20"),
      status: "draft",
      finalizedAt: ms("2026-11-10"),
      dueAt: null,
      ownerId: null,
    } as any;
    const result = build(source({ monthly: [report] }));
    const task = result.tasks.find(task => task.kind === "monthly_inspection")!;
    expect(task.status).toBe("delivered");
    expect(task.approvedCount).toBe(0);
    expect(
      result.tasks.find(task => task.kind === "weekly_gc")?.deliveredCount
    ).toBe(0);
  });
  it("uses e-GAR registration date, separates collection, corrected tonnes; no invented volume", () => {
    const waste = {
      id: 8,
      projectId: 1,
      companyId: 10,
      createdAt: new Date("2026-11-03"),
      date: ms("2026-10-15"),
      quantity: "1.5",
      correctedQuantity: "2,25",
      egarId: "EGAR-1",
    } as any;
    const result = build(source({ waste: [waste] }));
    expect(result.summary.wasteCount).toBe(1);
    expect(result.summary.wasteTonnes).toBe(2.25);
    expect(
      result.tasks.find(task => task.reason === "recorded")?.collectionAt
    ).toBe(waste.date);
    expect(
      result.tasks.find(
        task => task.kind === "waste" && task.reason === "unconfigured"
      )?.dueAt
    ).toBeNull();
    expect(
      build(source({ waste: [waste] }), ms("2026-11-02")).summary.wasteCount
    ).toBe(0);
  });
  it("waste obligation needs explicit rule, counts records within assigned scope only", () => {
    const data = source({
      requirements: [rule({ companyId: 10 })],
      waste: [
        {
          id: 8,
          projectId: 1,
          companyId: 20,
          createdAt: new Date("2026-11-03"),
          date: ms("2026-11-01"),
          quantity: "invalid",
          correctedQuantity: null,
        } as any,
      ],
    });
    const result = build(data, ms("2026-12-20"));
    expect(
      result.tasks.find(task => task.id.startsWith("requirement:"))
        ?.deliveredCount
    ).toBe(0);
    expect(result.summary.invalidWasteQuantities).toBe(1);
    expect(result.summary.wasteTonnes).toBe(0);
  });
});
describe("reporting control CSV", () => {
  it("escapes cells, defends formulas with whitespace, plus/minus and controls", () => {
    expect(safeCsvCell('a,"b"')).toBe('"a,""b"""');
    for (const value of ["=CMD()", "  +cmd", "\t@formula", "-cmd", "\ntext"])
      expect(safeCsvCell(value)).toMatch(/^"'/);
    expect(safeCsvCell("Project 1")).toBe('"Project 1"');
  });
  it("includes actual submission and collection dates, not browser-local dates", () => {
    const result = build();
    const csv = controlTasksCsv(result.tasks);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Due (UTC)");
    expect(csv).toContain("2026-11-09T23:59:59.999Z");
  });
});
