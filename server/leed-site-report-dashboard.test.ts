import { describe, expect, it } from "vitest";
import {
  buildSiteReportDashboard,
  isSiteReportActionOverdue,
  parseSiteReportActionDate,
  siteReportPeriodOverlaps,
  summarizeSiteReportActions,
  type DashboardReport,
} from "../shared/leed-site-report-dashboard";
import { blankSiteReportContent } from "../shared/leed-site-reports-templates";
import {
  summarizeSiteReport,
  siteReportFinalizationProblems,
} from "./leed-site-reports-data";

const now = Date.UTC(2026, 10, 5, 12);
const start = Date.UTC(2026, 10, 1);
const end = Date.UTC(2026, 11, 1) - 1;
function summary(type: "esq" | "iaq" = "esq") {
  const content = blankSiteReportContent(type);
  return {
    content,
    report: {
      type,
      status: "draft" as const,
      contentJson: JSON.stringify(content),
    },
  };
}
function report(change: Partial<DashboardReport> = {}): DashboardReport {
  return {
    id: 1,
    companyId: 2,
    type: "esq",
    cadence: "monthly",
    periodStart: start,
    periodEnd: end,
    reportNumber: 1,
    status: "draft",
    revision: 1,
    updatedAt: now,
    ...summarizeSiteReport(summary().report, undefined, now),
    ...change,
  };
}
function dashboard(
  reports: DashboardReport[],
  change: Record<string, unknown> = {}
) {
  return buildSiteReportDashboard({
    reports,
    companies: [{ id: 2, name: "EE" }],
    settings: [],
    responsibles: [],
    now,
    start: null,
    end: null,
    type: "all",
    ...change,
  });
}

describe("deterministic NC calendar dates", () => {
  it("accepts validated ISO and dd/mm/yyyy dates as UTC epoch, including leap days", () => {
    expect(parseSiteReportActionDate(" 29/02/2024 ")).toBe(
      Date.UTC(2024, 1, 29)
    );
    expect(parseSiteReportActionDate("2026-11-05")).toBe(Date.UTC(2026, 10, 5));
    expect(parseSiteReportActionDate("2026-11-05T13:30:12.25+01:00")).toBe(
      Date.UTC(2026, 10, 5, 12, 30, 12, 250)
    );
    expect(parseSiteReportActionDate("2026-11-05T12:30Z")).toBe(
      Date.UTC(2026, 10, 5, 12, 30)
    );
  });
  it("rejects rollovers, local timestamps, ambiguous prose, invalid offsets and invalid values", () => {
    for (const value of [
      "",
      "31/04/2026",
      "29/02/2026",
      "2026-02-30",
      "2026-13-01",
      "2026-00-01",
      "11/5/2026",
      "November 5 2026",
      "tomorrow",
      "2026-11-05T12:00",
      "2026-11-05T24:00Z",
      "2026-11-05T12:60Z",
      "2026-11-05T12:00+14:01",
      "2026-11-05T12:00+02:60",
      123,
      null,
    ])
      expect(parseSiteReportActionDate(value)).toBeNull();
  });
  it("does not mark today/future/invalid deadlines overdue and preserves exact explicit instants", () => {
    expect(isSiteReportActionOverdue("05/11/2026", now)).toBe(false);
    expect(isSiteReportActionOverdue("2026-11-04", now)).toBe(true);
    expect(isSiteReportActionOverdue("2026-12-01", now)).toBe(false);
    expect(isSiteReportActionOverdue("bad date", now)).toBe(false);
    expect(isSiteReportActionOverdue("2026-11-04", NaN)).toBe(false);
    expect(isSiteReportActionOverdue("2026-11-05T11:59:59Z", now)).toBe(true);
    expect(isSiteReportActionOverdue("2026-11-05T12:00:00Z", now)).toBe(false);
  });
});

describe("NC row records and bounded active actions", () => {
  it("ignores both blank template tables and owner/date-only rows", () => {
    const content = blankSiteReportContent("iaq");
    content.nonConformities.push({
      Owner: "Existing owner",
      Deadline: "2026-11-04",
      "Date closed": "2026-11-05",
    });
    expect(summarizeSiteReportActions(content, now)).toEqual({
      activeNC: 0,
      closedNC: 0,
      overdueNC: 0,
      undatedNC: 0,
      activeActions: [],
    });
  });
  it("identifies NC/BMP/item/found/action rows and only closes with a calendar-valid Date closed", () => {
    const content = {
      nonConformities: [
        {
          "NC no.": "NC-1",
          "Non-compliance found": "Dust",
          "Corrective action": "Control dust",
          Owner: "EE",
          Deadline: "04/11/2026",
          "Date closed": "invalid",
        },
        { "BMP no.": "18", Deadline: "05/11/2026" },
        { "Item no.": "3", Deadline: "2026-12-01" },
        { "Non-compliance found": "Leak", Deadline: "31/02/2026" },
        { "Corrective action": "Repair", "Date closed": "2026-11-04" },
      ],
      closedActions: [
        {
          "NC no.": "NC-1",
          "Action implemented": "Repair recorded",
          "Date closed": "05/11/2026",
        },
        {
          "NC no.": "NC-2",
          "Action implemented": "Unverified closure",
          "Date closed": "done",
        },
      ],
    };
    const result = summarizeSiteReportActions(content, now);
    expect(result).toMatchObject({
      activeNC: 5,
      closedNC: 2,
      overdueNC: 1,
      undatedNC: 2,
    });
    expect(result.activeActions[0]).toEqual({
      reference: "NC-1",
      description: "Control dust",
      owner: "EE",
      deadline: Date.UTC(2026, 10, 4),
      overdue: true,
    });
    // Repeated NC-1 counts as two report records, not deduplicated worldwide.
    expect(result.activeNC + result.closedNC).toBe(7);
  });
  it("caps returned actions at 20, strings at 180, while preserving all record counters", () => {
    const text = "a".repeat(300);
    const result = summarizeSiteReportActions(
      {
        nonConformities: Array.from({ length: 30 }, (_, index) => ({
          "NC no.": text,
          "Corrective action": text,
          Owner: text,
          Deadline: index === 29 ? "2026-11-04" : "2026-12-01",
        })),
        closedActions: [],
      },
      now
    );
    expect(result.activeNC).toBe(30);
    expect(result.activeActions).toHaveLength(20);
    expect(result.activeActions[0].overdue).toBe(true);
    for (const row of result.activeActions)
      for (const key of ["reference", "description", "owner"] as const)
        expect(row[key].length).toBe(180);
  });
});

describe("persisted report insight and true server readiness", () => {
  it("counts a genuinely blank ESQ/IAQ checklist without invented assessments or NC", () => {
    for (const type of ["esq", "iaq"] as const) {
      const { insight, activeActions } = summarizeSiteReport(
        summary(type).report,
        undefined,
        now
      );
      expect(insight).toMatchObject({
        totalItems: type === "esq" ? 56 : 38,
        assessed: 0,
        pending: type === "esq" ? 56 : 38,
        incorrect: 0,
        activeNC: 0,
        closedNC: 0,
        photos: 0,
        readyToFinalize: false,
        invalidContent: false,
        declaredAttachments: 0,
      });
      expect(insight.totalAttachments).toBeGreaterThan(0);
      expect(activeActions).toEqual([]);
    }
  });
  it("counts C/I/NA as assessed, requires corrective comments, and keeps declared attachments separate", () => {
    const { content, report } = summary("iaq");
    content.items[0].status = "C";
    content.items[1].status = "I";
    content.items[1].comment = " \t ";
    content.items[2].status = "NA";
    content.attachments[0].checked = true;
    report.contentJson = JSON.stringify(content);
    expect(summarizeSiteReport(report, undefined, now).insight).toMatchObject({
      assessed: 3,
      pending: 35,
      incorrect: 1,
      missingCorrectiveComments: 1,
      declaredAttachments: 1,
      photos: 0,
      readyToFinalize: false,
    });
  });
  it("matches actual finalize checks, not caption completeness, NC closure or certification", () => {
    const { content, report } = summary();
    content.items.forEach(item => (item.status = "NA"));
    content.nonConformities = [{ "NC no.": "1", Deadline: "2026-11-04" }];
    report.contentJson = JSON.stringify(content);
    const selected = {
      reportId: 1,
      photos: 2,
      uniquePhotos: 1,
      completePhotos: 0,
      invalidForFinalizePhotos: 0,
    };
    expect(
      siteReportFinalizationProblems("esq", content, [
        { itemNumber: 1, takenAt: start, location: "Zone" },
      ])
    ).toEqual([]);
    expect(summarizeSiteReport(report, selected, now).insight).toMatchObject({
      readyToFinalize: true,
      activeNC: 1,
      overdueNC: 1,
      assessed: 56,
      completePhotos: 0,
      missingPhotoMetadata: 2,
    });
    expect(
      summarizeSiteReport(
        report,
        { ...selected, invalidForFinalizePhotos: 1 },
        now
      ).insight.readyToFinalize
    ).toBe(false);
    expect(
      summarizeSiteReport({ ...report, status: "finalized" }, selected, now)
        .insight.readyToFinalize
    ).toBe(false);
    content.items[0].status = "I";
    report.contentJson = JSON.stringify(content);
    expect(
      summarizeSiteReport(report, selected, now).insight.readyToFinalize
    ).toBe(false);
    content.items[0].comment = "Repair seal";
    report.contentJson = JSON.stringify(content);
    expect(
      summarizeSiteReport(report, selected, now).insight.readyToFinalize
    ).toBe(true);
  });
  it("invalid JSON, incomplete/duplicate item sets and invalid status never invent compliance", () => {
    const incomplete = blankSiteReportContent("esq");
    incomplete.items.pop();
    const duplicate = blankSiteReportContent("esq");
    duplicate.items[1].number = 1;
    const badStatus = blankSiteReportContent("esq");
    (badStatus.items[0] as any).status = "compliant";
    for (const contentJson of [
      "{",
      "null",
      "{}",
      JSON.stringify(incomplete),
      JSON.stringify(duplicate),
      JSON.stringify(badStatus),
    ]) {
      expect(
        summarizeSiteReport(
          { type: "esq", status: "draft", contentJson },
          undefined,
          now
        ).insight
      ).toMatchObject({
        invalidContent: true,
        assessed: 0,
        pending: 56,
        readyToFinalize: false,
        activeNC: 0,
      });
    }
  });
});

describe("dashboard period overlap, totals, observed months and manual schedules", () => {
  it("uses inclusive overlap, rejecting reversed/invalid dates", () => {
    expect(
      siteReportPeriodOverlaps(
        start,
        end,
        Date.UTC(2026, 10, 5),
        Date.UTC(2026, 10, 7)
      )
    ).toBe(true);
    expect(siteReportPeriodOverlaps(start, end, end, end)).toBe(true);
    expect(siteReportPeriodOverlaps(start, end, end + 1, null)).toBe(false);
    expect(siteReportPeriodOverlaps(start, end, null, start - 1)).toBe(false);
    for (const args of [
      [end, start, null, null],
      [NaN, end, null, null],
      [start, end, end, start],
      [start, end, Infinity, null],
    ])
      expect(
        siteReportPeriodOverlaps(
          ...(args as [number, number, number | null, number | null])
        )
      ).toBe(false);
  });
  it("returns honest zero totals for empty data without creating expected periods", () => {
    expect(dashboard([])).toMatchObject({
      reports: [],
      trend: [],
      schedules: [],
      totals: {
        reports: 0,
        drafts: 0,
        finalized: 0,
        totalItems: 0,
        assessed: 0,
        pending: 0,
        incorrect: 0,
        photos: 0,
        completePhotos: 0,
        activeNC: 0,
        overdueNC: 0,
        readyDrafts: 0,
        invalidReports: 0,
      },
    });
  });
  it("filters type and overlap without mutating data, includes real future reports, and aggregates observed months once", () => {
    const future = report({
      id: 2,
      type: "iaq",
      status: "finalized",
      periodStart: Date.UTC(2027, 0, 1),
      periodEnd: Date.UTC(2027, 1, 1) - 1,
    });
    const invalid = report({
      id: 3,
      insight: { ...report().insight, invalidContent: true },
    });
    const ready = report({
      id: 4,
      insight: {
        ...report().insight,
        assessed: 56,
        pending: 0,
        readyToFinalize: true,
      },
    });
    const rows = [report(), future, invalid, ready];
    expect(dashboard(rows).totals).toMatchObject({
      reports: 4,
      drafts: 3,
      finalized: 1,
      readyDrafts: 1,
      invalidReports: 1,
    });
    expect(dashboard(rows).trend).toEqual([
      { month: "2026-11", labelKey: "month.november", drafts: 3, finalized: 0 },
      { month: "2027-01", labelKey: "month.january", drafts: 0, finalized: 1 },
    ]);
    const filtered = dashboard(rows, {
      type: "esq",
      start: Date.UTC(2026, 10, 10),
      end: Date.UTC(2026, 10, 11),
    });
    expect(filtered.reports.map(row => row.id)).toEqual([1, 3, 4]);
    expect(rows).toHaveLength(4);
    expect(dashboard(rows, { start: end + 1, end: start }).reports).toEqual([]);
  });
  it("manual past deadline only needs review even with a finalized report, never implies missing/delivered reports", () => {
    const settings = [
      {
        companyId: 2,
        type: "esq" as const,
        cadence: "monthly" as const,
        nextDueAt: start,
        responsibleId: 9,
      },
      {
        companyId: 2,
        type: "iaq" as const,
        cadence: "fortnightly" as const,
        nextDueAt: now + 1,
        responsibleId: null,
      },
    ];
    const result = dashboard([report({ status: "finalized" })], {
      settings,
      responsibles: [{ id: 9, fullName: "Existing responsible" }],
    });
    expect(result.schedules[0]).toMatchObject({
      needsDeadlineReview: true,
      companyName: "EE",
      responsibleName: "Existing responsible",
    });
    expect(result.schedules[1].needsDeadlineReview).toBe(false);
    expect(dashboard([], { settings }).schedules[0].needsDeadlineReview).toBe(
      true
    );
    expect(dashboard([], { settings }).trend).toEqual([]);
    expect(result.schedules[0]).not.toHaveProperty("missingDelivery");
    expect(result.schedules[0]).not.toHaveProperty("fulfilled");
    expect(dashboard([], { settings, type: "iaq" }).schedules).toHaveLength(1);
  });
});
