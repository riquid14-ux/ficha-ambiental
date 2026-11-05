// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  LeedSiteReportDashboard,
  siteReportSummaryCsv,
  type LeedSiteReportDashboardProps,
} from "../client/src/components/leed/LeedSiteReportDashboard";
import type { SiteReportInsight } from "../shared/leed-site-report-dashboard";

type ReportList = LeedSiteReportDashboardProps["list"];
const insight: SiteReportInsight = {
  totalItems: 10,
  assessed: 6,
  pending: 4,
  incorrect: 1,
  missingCorrectiveComments: 1,
  photos: 3,
  uniquePhotos: 2,
  completePhotos: 2,
  missingPhotoMetadata: 1,
  declaredAttachments: 1,
  totalAttachments: 4,
  activeNC: 1,
  closedNC: 0,
  overdueNC: 1,
  undatedNC: 0,
  readyToFinalize: false,
  invalidContent: false,
};
const report = {
  id: 21,
  companyId: 8,
  type: "esq",
  cadence: "fortnightly",
  periodStart: Date.UTC(2026, 9, 27),
  periodEnd: Date.UTC(2026, 10, 10) - 1,
  reportNumber: 7,
  status: "draft",
  revision: 2,
  updatedAt: Date.UTC(2026, 10, 4),
  insight,
  activeActions: [
    {
      reference: "NC-07",
      description: "Repair sediment control",
      owner: "Owner Alpha",
      deadline: Date.UTC(2026, 10, 2),
      overdue: true,
    },
  ],
};
const props = () => ({
  list: {
    companies: [
      { id: 8, name: "Contractor Alpha" },
      { id: 9, name: "Contractor Beta" },
    ],
    reports: [
      report,
      {
        ...report,
        id: 22,
        companyId: 9,
        type: "iaq",
        reportNumber: 8,
        status: "finalized",
        insight: {
          ...insight,
          assessed: 10,
          pending: 0,
          incorrect: 0,
          missingCorrectiveComments: 0,
          activeNC: 0,
          overdueNC: 0,
        },
        activeActions: [],
      },
    ],
    settings: [
      {
        companyId: 9,
        type: "iaq",
        cadence: "monthly",
        nextDueAt: Date.UTC(2026, 10, 1),
        responsibleId: 31,
      },
    ],
    responsibles: [{ id: 31, name: "Owner Beta", fullName: null }],
    canCreate: true,
    canManage: true,
  } as unknown as ReportList,
  tx: (_pt: string, en: string) => en,
  language: "en" as const,
  onOpenReport: vi.fn(),
  onConfigure: vi.fn(),
  onCreate: vi.fn(),
  onRefresh: vi.fn(),
  refreshing: false,
});
let data: ReturnType<typeof props>;
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 10, 5, 13));
  data = props();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const show = () => render(createElement(LeedSiteReportDashboard, data));

function summary() {
  return within(screen.getByLabelText("Visible scope summary"));
}

describe("LEED site report control room", () => {
  it("does not report invalid content as prepared or zero open NCs", () => {
    data.list.reports = [
      {
        ...report,
        insight: { ...insight, invalidContent: true, assessed: 0, activeNC: 0 },
      },
    ] as unknown as ReportList["reports"];
    show();
    expect(
      summary().getAllByText("—", { selector: ".lsc-kpi-value > strong" })
    ).toHaveLength(2);
    expect(screen.getByText("Review report structure")).toBeTruthy();
    expect(screen.queryByText("Draft ready for final review")).toBeNull();
  });

  it("renders real metrics, explicit NC units, photo references and review-not-certification labels", () => {
    show();
    expect(screen.getByRole("heading", { name: "Control room" })).toBeTruthy();
    const metrics = summary();
    expect(metrics.getByText("Draft preparation")).toBeTruthy();
    expect(metrics.getByText("Open NC records")).toBeTruthy();
    expect(
      metrics.getByText("Sum of records across reports; not unique NCs")
    ).toBeTruthy();
    expect(metrics.getByText("references")).toBeTruthy();
    expect(
      screen.getByText(/Operational view, not certification/)
    ).toBeTruthy();
    expect(
      screen
        .getByRole("img", { name: /Monthly reports bar chart/ })
        .getAttribute("aria-label")
    ).toContain("2026-10: 1 drafts, 1 finalized");
    expect(
      screen.getByLabelText("2026-10: 1 drafts, 1 finalized")
    ).toBeTruthy();
  });
  it("filters authorized companies, report type, overlapping dates and resets all filters", async () => {
    const user = userEvent.setup();
    show();
    await user.selectOptions(screen.getByLabelText("Contractor company"), "8");
    expect(
      summary().getAllByText("1", { selector: ".lsc-kpi-value > strong" })[0]
    ).toBeTruthy();
    expect(
      screen.queryByText("Contractor Beta", { selector: ".lsc-table-title" })
    ).toBeNull();
    await user.selectOptions(screen.getByLabelText("Report period"), "custom");
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-11-03" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-11-05" },
    });
    // A report starting in October is included when its period overlaps November.
    expect(
      summary().getAllByText("1", { selector: ".lsc-kpi-value > strong" })[0]
    ).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Report type"), "iaq");
    expect(
      summary().getAllByText("0", { selector: ".lsc-kpi-value > strong" })
    ).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(
      (screen.getByLabelText("Contractor company") as HTMLSelectElement).value
    ).toBe("all");
    expect(
      (screen.getByLabelText("Report type") as HTMLSelectElement).value
    ).toBe("all");
    expect(
      (screen.getByLabelText("Report period") as HTMLSelectElement).value
    ).toBe("all");
    expect(
      summary().getByText("2", { selector: ".lsc-kpi-value > strong" })
    ).toBeTruthy();
  });
  it("never interprets manual nextDueAt as an overdue submission and shows all company/type combinations", () => {
    data.list.reports = [];
    show();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    expect(screen.getByText("Past deadline to review")).toBeTruthy();
    expect(within(table).getByText("Owner Beta")).toBeTruthy();
    expect(
      within(table).getAllByText("Does not imply non-compliance")
    ).toHaveLength(4);
    expect(
      screen.queryByText(/overdue submission/i, { selector: ".lsc-alert" })
    ).toBeNull();
    expect(screen.getByText("No reporting data yet")).toBeTruthy();
    expect(
      screen
        .getByRole("tab", { name: /Contractor schedule/ })
        .getAttribute("aria-selected")
    ).toBe("true");
  });
  it("preserves read-only access but permits EE schedule configuration without admin management", async () => {
    const user = userEvent.setup();
    data.list.canManage = false;
    show();
    await user.click(
      screen.getByRole("button", { name: "Configure Contractor Alpha · ESQ" })
    );
    expect(data.onConfigure).toHaveBeenCalledWith(8, "esq");
    cleanup();
    data.list.canCreate = false;
    show();
    expect(screen.queryByRole("button", { name: /Configure / })).toBeNull();
    expect(screen.queryByRole("button", { name: "New report" })).toBeNull();
    expect(screen.getByText("Read-only access")).toBeTruthy();
    await user.click(
      screen.getByRole("button", {
        name: "Open ESQ / ESC · Report #7 · Contractor Alpha",
      })
    );
    expect(data.onOpenReport).toHaveBeenCalledWith(21);
  });
  it("routes actionable priorities and evidence links to zero-based checklist, NC, photos and attachments sections", async () => {
    const user = userEvent.setup();
    show();
    await user.click(
      screen.getByRole("button", { name: "Open NC · ESQ / ESC · Report #7" })
    );
    expect(data.onOpenReport).toHaveBeenLastCalledWith(21, 3);
    await user.click(
      screen.getByRole("button", {
        name: "Assess items · ESQ / ESC · Report #7",
      })
    );
    expect(data.onOpenReport).toHaveBeenLastCalledWith(21, 2);
    await user.click(screen.getByRole("tab", { name: /Evidence quality/ }));
    expect(screen.getAllByText("2 distinct originals")[0]).toBeTruthy();
    expect(
      screen.getAllByText("2/3 with caption / date / location")[0]
    ).toBeTruthy();
    expect(screen.getAllByText("checked in template")).toHaveLength(2);
    await user.click(
      screen.getByRole("button", { name: "Photos · ESQ / ESC · Report #7" })
    );
    expect(data.onOpenReport).toHaveBeenLastCalledWith(21, 5);
    await user.click(
      screen.getByRole("button", {
        name: "Attachments · ESQ / ESC · Report #7",
      })
    );
    expect(data.onOpenReport).toHaveBeenLastCalledWith(21, 7);
  });
  it("renders unknown legacy insights as unknown, never a fake zero or 100%", async () => {
    const user = userEvent.setup();
    data.list.reports = [
      { ...report, insight: undefined, activeActions: undefined },
    ] as unknown as ReportList["reports"];
    show();
    expect(
      summary().getAllByText("—", { selector: ".lsc-kpi-value > strong" })
    ).toHaveLength(3);
    expect(screen.getByText(/means unknown data, not zero/)).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Evidence quality/ }));
    expect(screen.getByText("— Analysis unavailable")).toBeTruthy();
    expect(screen.queryByText("Ready for review")).toBeNull();
  });
  it("rejects reversed date ranges without removing the manual contractor schedule", async () => {
    const user = userEvent.setup();
    show();
    await user.selectOptions(screen.getByLabelText("Report period"), "custom");
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-11-15" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-11-01" },
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "end date cannot precede"
    );
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(
      5
    );
  });
  it("connects refresh/create actions and keyboard-operable detail tabs", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: "Refresh data" }));
    expect(data.onRefresh).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "New report" }));
    expect(data.onCreate).toHaveBeenCalledOnce();
    const agenda = screen.getByRole("tab", { name: /Contractor schedule/ });
    agenda.focus();
    await user.keyboard("{ArrowRight}");
    expect(
      screen
        .getByRole("tab", { name: /Evidence quality/ })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(
      screen.getByRole("tab", { name: /Evidence quality/ }).id
    );
  });
  it("renders complete Portuguese copy rather than untranslated hardcoded labels", () => {
    data.language = "pt" as "en";
    data.tx = (pt: string) => pt;
    show();
    expect(
      screen.getByRole("heading", { name: "Sala de controlo" })
    ).toBeTruthy();
    expect(screen.getByLabelText("Tipo de relatório")).toBeTruthy();
    expect(screen.getByText("Registos NC em aberto")).toBeTruthy();
  });
});

describe("site-report CSV summary safety", () => {
  it("uses UTF-8 BOM, quotes fields, preserves multiline/semicolon text and neutralizes formulas", () => {
    const csv = siteReportSummaryCsv([
      [
        "Company; name",
        '=HYPERLINK("bad")',
        "  +SUM(1)",
        "@cmd",
        "-formula",
        "\t=cmd",
        "Multiline\ntext",
        42,
        null,
      ],
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Company; name"');
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(csv).toContain('"\'  +SUM(1)"');
    expect(csv).toContain('"\'@cmd"');
    expect(csv).toContain('"\'-formula"');
    expect(csv).toContain('"\'\t=cmd"');
    expect(csv).toContain('"Multiline\ntext";"42";""\r\n');
  });
});
