// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  blankSiteReportContent,
  getSiteReportTemplate,
} from "../shared/leed-site-reports-templates";
const mocks = vi.hoisted(() => ({
  language: "en",
  canEdit: true,
  canManage: true,
  get: null as any,
  list: null as any,
  candidates: [] as any[],
  calls: {} as Record<string, ReturnType<typeof vi.fn>>,
  refresh: vi.fn(),
  setProject: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({ setActiveProjectId: mocks.setProject }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    leedSiteReports: Object.fromEntries([
      ...[
        "create",
        "save",
        "preload",
        "addPhoto",
        "uploadPhoto",
        "updatePhoto",
        "removePhoto",
        "finalize",
        "configureSchedule",
        "exportWord",
      ].map(name => [
        name,
        {
          useMutation: () => ({
            mutateAsync: mocks.calls[name],
            isPending: false,
            reset: vi.fn(),
          }),
        },
      ]),
      [
        "list",
        {
          useQuery: () => ({
            data: mocks.list,
            isLoading: false,
            refetch: mocks.refresh,
          }),
        },
      ],
      [
        "get",
        {
          useQuery: () => ({
            data: mocks.get,
            isLoading: false,
            refetch: async () => ({ data: mocks.get }),
          }),
        },
      ],
      [
        "candidates",
        {
          useQuery: () => ({
            data: mocks.candidates,
            isLoading: false,
            refetch: mocks.refresh,
          }),
        },
      ],
    ]),
  },
}));
import {
  LeedSiteReports,
  siteReportPeriod,
} from "../client/src/components/leed/LeedSiteReports";
const report = {
  id: 21,
  projectId: 2,
  companyId: 8,
  type: "esq" as const,
  cadence: "fortnightly" as const,
  periodStart: Date.UTC(2026, 10, 1),
  periodEnd: Date.UTC(2026, 10, 15) - 1,
  reportNumber: 7,
  status: "draft" as const,
  revision: 1,
};
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  mocks.language = "en";
  mocks.list = {
    reports: [report],
    companies: [
      { id: 8, name: "Contractor Alpha" },
      { id: 9, name: "Contractor Beta" },
    ],
    canCreate: true,
    canManage: true,
    settings: [],
    responsibles: [],
  };
  mocks.get = {
    report: { ...report },
    content: blankSiteReportContent("esq"),
    photos: [],
    template: getSiteReportTemplate("esq"),
    canEdit: true,
    projectName: "SIN02",
    companyName: "Contractor Alpha",
    leedSystem: "LEED v4.1",
    mapping: {},
  };
  mocks.get.content.identification["Submitted to"] = "CBRE";
  mocks.candidates = [];
  for (const name of [
    "create",
    "save",
    "preload",
    "addPhoto",
    "uploadPhoto",
    "updatePhoto",
    "removePhoto",
    "finalize",
    "configureSchedule",
    "exportWord",
  ]) {
    mocks.calls[name] = vi.fn(async (input: any) => {
      if (name === "save") {
        mocks.get.content = input.content;
        mocks.get.report.revision = input.expectedRevision + 1;
      }
      return { id: 22, revision: input.expectedRevision + 1, added: 0 };
    });
  }
  mocks.refresh.mockResolvedValue({ data: mocks.list });
  vi.spyOn(window, "confirm").mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function openReport() {
  const user = userEvent.setup();
  render(createElement(LeedSiteReports, { projectId: 2 }));
  await user.click(within(document.querySelector('.lsr-header') as HTMLElement).getByRole("button", { name: "Report list" }));
  await user.click(screen.getByRole("button", { name: /ESCReport #7/ }));
  return user;
}
describe("site report calendar inputs", () => {
  it("uses inclusive 14-day UTC intervals across month bounds", () => {
    expect(siteReportPeriod("fortnightly", "2026-11-25")).toEqual({
      periodStart: Date.UTC(2026, 10, 25),
      periodEnd: Date.UTC(2026, 11, 9) - 1,
    });
  });
  it("normalizes any day to the complete leap-year calendar month", () => {
    expect(siteReportPeriod("monthly", "2028-02-18")).toEqual({
      periodStart: Date.UTC(2028, 1, 1),
      periodEnd: Date.UTC(2028, 2, 1) - 1,
    });
    expect(siteReportPeriod("monthly", "2026-02-30")).toBeNull();
  });
});
describe("LEED site reports UI", () => {
  it("creates a scoped 14-day draft without any automatic preload or finalize", async () => {
    const user = userEvent.setup();
    render(createElement(LeedSiteReports, { projectId: 2 }));
    await user.click(within(document.querySelector('.lsr-header') as HTMLElement).getByRole("button", { name: "New report" }));
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-11-01" },
    });
    expect(screen.getByLabelText("Automatic end (inclusive)")).toHaveProperty(
      "value",
      "2026-11-14"
    );
    await user.click(screen.getByRole("button", { name: "Create draft" }));
    expect(mocks.calls.create).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 2,
        companyId: 8,
        type: "esq",
        cadence: "fortnightly",
        periodStart: Date.UTC(2026, 10, 1),
        periodEnd: Date.UTC(2026, 10, 15) - 1,
        copyFromId: undefined,
      })
    );
    expect(mocks.calls.preload).not.toHaveBeenCalled();
    expect(mocks.calls.finalize).not.toHaveBeenCalled();
  });
  it("renders all nine sections and saves checklist content persistently with expected revision", async () => {
    const user = await openReport();
    expect(
      within(
        screen.getByRole("navigation", { name: "Report sections" })
      ).getAllByRole("button")
    ).toHaveLength(9);
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Report sections" })
      ).getByRole("button", { name: /Measures checklist/ })
    );
    await user.selectOptions(screen.getByLabelText("Item 1 assessment"), "I");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(mocks.calls.save).toHaveBeenCalledWith(
      expect.objectContaining({
        reportId: 21,
        expectedRevision: 1,
        content: expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({ number: 1, status: "I" }),
          ]),
        }),
      })
    );
    expect(mocks.calls.finalize).not.toHaveBeenCalled();
  });
  it("keeps PM/RAA/Owner in read-only and exports without write actions", async () => {
    mocks.list.canCreate = false;
    mocks.list.canManage = false;
    mocks.get.canEdit = false;
    const user = await openReport();
    expect(screen.queryByRole("button", { name: "New report" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Finalize…" })).toBeNull();
    expect(
      screen.getByLabelText("Contract / package").matches(":disabled")
    ).toBe(true);
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Report sections" })
      ).getByRole("button", { name: /Photographic record/ })
    );
    expect(
      screen.queryByRole("button", { name: "Preload period photos" })
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Word" })).toBeTruthy();
  });
  it("downloads its own Blob Word without treating export as leaving the page", async () => {
    const NativeURL = URL;
    vi.stubGlobal(
      "URL",
      Object.assign(class extends NativeURL {}, {
        createObjectURL: vi.fn(
          () => `blob:${window.location.origin}/report-word`
        ),
        revokeObjectURL: vi.fn(),
      })
    );
    mocks.calls.exportWord.mockResolvedValue({
      data: btoa("test-word"),
      filename: "report.docx",
    });
    let downloadPrevented: boolean | undefined;
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        this.addEventListener(
          "click",
          event => {
            downloadPrevented = event.defaultPrevented;
            // Record the document capture guard, then suppress jsdom's unsupported
            // default navigation; this handler is not application code.
            event.preventDefault();
          },
          { once: true }
        );
        const event = new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
        });
        this.dispatchEvent(event);
      });
    try {
      const user = await openReport();
      await user.click(screen.getByRole("button", { name: "Word" }));
      await waitFor(() => expect(anchorClick).toHaveBeenCalledOnce());
      expect(downloadPrevented).toBe(false);
      expect(window.confirm).not.toHaveBeenCalled();
      expect(mocks.calls.exportWord).toHaveBeenCalledWith({
        reportId: 21,
        language: "en",
      });
      await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledOnce(), {
        timeout: 2000,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("still guards external downloads and ordinary Blob navigation with unsaved changes", async () => {
    const user = await openReport();
    await user.type(
      screen.getByLabelText("Contract / package"),
      "Unsaved package"
    );
    for (const config of [
      { href: "https://other.example/report.docx", download: true },
      { href: `blob:${window.location.origin}/other-page`, download: false },
    ]) {
      const anchor = document.createElement("a");
      anchor.href = config.href;
      if (config.download) anchor.download = "report.docx";
      document.body.appendChild(anchor);
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      anchor.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      anchor.remove();
    }
    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(mocks.calls.save).not.toHaveBeenCalled();
  });
  it("discloses source-week provenance, shows truthful photo emptiness and never infers compliance on preload", async () => {
    const user = await openReport();
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Report sections" })
      ).getByRole("button", { name: /Photographic record/ })
    );
    expect(
      screen.getByText(/No photos selected for this item \/ period/)
    ).toBeTruthy();
    expect(
      screen.getByText(/Week \/ FC is provenance, not capture date/)
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Preload period photos" })
    );
    await waitFor(() =>
      expect(mocks.calls.preload).toHaveBeenCalledWith({
        reportId: 21,
        expectedRevision: 1,
      })
    );
    expect(mocks.calls.save).not.toHaveBeenCalled();
    expect(screen.getByText(/no assessments were changed/)).toBeTruthy();
  });
  it("requires explicit finalization and blocks pending checklist or incomplete photo metadata", async () => {
    const user = await openReport();
    await user.click(screen.getByRole("button", { name: "Finalize…" }));
    expect(
      screen.getByRole("button", { name: "Confirm finalization" })
    ).toHaveProperty("disabled", true);
    expect(mocks.calls.finalize).not.toHaveBeenCalled();
  });
  it("edits preloaded capture metadata without guessing a date from its source week", async () => {
    mocks.get.photos = [
      {
        id: 40,
        itemNumber: 1,
        sourceKind: "image",
        sourceId: 5,
        fileKey: "source.jpg",
        url: "/photo.jpg",
        filename: "source.jpg",
        mimeType: "image/jpeg",
        caption: "",
        location: "",
        takenAt: null,
        weekYear: 2026,
        weekNumber: 45,
        measureNumber: "23",
        submissionId: 8,
      },
    ];
    mocks.candidates = [
      {
        id: 5,
        sourceKind: "image",
        itemNumbers: [1],
        filename: "source.jpg",
        url: "/photo.jpg",
        mimeType: "image/jpeg",
        weekYear: 2026,
        weekNumber: 45,
        measureNumber: "23",
        submissionId: 8,
        companyName: "Contractor Alpha",
        sourceStatus: "approved",
      },
    ];
    const user = await openReport();
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Report sections" })
      ).getByRole("button", { name: /Photographic record/ })
    );
    expect(screen.getByLabelText("Actual capture date")).toHaveProperty(
      "value",
      ""
    );
    await user.type(screen.getByLabelText("Caption"), "North slope stabilized");
    await user.type(screen.getByLabelText("Location on site"), "North slope");
    fireEvent.change(screen.getByLabelText("Actual capture date"), {
      target: { value: "2026-11-05" },
    });
    await user.click(screen.getByRole("button", { name: "Save metadata" }));
    expect(mocks.calls.updatePhoto).toHaveBeenCalledWith({
      reportId: 21,
      expectedRevision: 1,
      photoId: 40,
      caption: "North slope stabilized",
      location: "North slope",
      takenAt: Date.UTC(2026, 10, 5),
    });
  });
  it("guards company and report changes when a draft has unsaved changes", async () => {
    const user = await openReport();
    await user.type(screen.getByLabelText("Contract / package"), "Package A");
    await user.click(within(document.querySelector('.lsr-header') as HTMLElement).getByRole("button", { name: "Control room" }));
    expect(window.confirm).toHaveBeenCalled();
    expect(screen.getByLabelText("Contract / package")).toHaveProperty(
      "value",
      "Package A"
    );
    expect(mocks.calls.save).not.toHaveBeenCalled();
  });
  it("uses direct Portuguese translations while retaining English template checks explicitly", async () => {
    mocks.language = "pt";
    const user = userEvent.setup();
    render(createElement(LeedSiteReports, { projectId: 2 }));
    await user.click(within(document.querySelector('.lsr-header') as HTMLElement).getByRole("button", { name: "Lista de relatórios" }));
    await user.click(screen.getByRole("button", { name: /ESCRelatório #7/ }));
    expect(
      screen.getByRole("button", { name: "Guardar rascunho" })
    ).toBeTruthy();
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Secções do relatório" })
      ).getByRole("button", { name: /Checklist de medidas/ })
    );
    expect(screen.getByText(/Texto do modelo \(EN\)/)).toBeTruthy();
  });
});
