// @vitest-environment jsdom
import React, { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  render,
  fireEvent,
  screen,
  cleanup,
  waitFor,
  within,
} from "@testing-library/react";
import {
  emptySin01State,
  sin01MonthlyFields,
  type Sin01State,
  type Sin01Workspace,
} from "../shared/sin01-certifications";
const mocks = vi.hoisted(() => ({
  project: { id: 12, code: "SIN01", active: 1 },
  language: "en" as "en" | "pt",
  queryData: null as Sin01Workspace | null,
  queryError: false,
  save: vi.fn(),
  upload: vi.fn(),
  refetch: vi.fn(),
  invalidate: vi.fn(async () => undefined),
  setData: vi.fn(),
  setProject: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      sin01Certifications: {
        workspace: { invalidate: mocks.invalidate, setData: mocks.setData },
      },
    }),
    sin01Certifications: {
      workspace: {
        useQuery: (input: unknown, options: unknown) => {
          mocks.query(input, options);
          return {
            data: mocks.queryData,
            isError: mocks.queryError,
            refetch: mocks.refetch,
          };
        },
      },
      save: { useMutation: () => ({ mutateAsync: mocks.save }) },
      uploadEvidence: { useMutation: () => ({ mutateAsync: mocks.upload }) },
    },
  },
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: mocks.project,
    setActiveProjectId: mocks.setProject,
    loading: false,
  }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("@/hooks/useBrandImage", () => ({
  useBrandImage: () => ({
    url: "/existing-brand.jpg",
    position: "center",
    mode: "background",
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    h("main", null, children),
}));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({
    title,
    actions,
  }: {
    title: string;
    actions: React.ReactNode;
  }) => h("header", null, h("h1", null, title), actions),
}));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) =>
    h("div", null, children),
  LineChart: ({ children }: { children: React.ReactNode }) =>
    h("div", { "data-testid": "monthly-chart" }, children),
  XAxis: () => h("span", { "data-testid": "x-axis" }),
  YAxis: () => h("span", { "data-testid": "y-axis" }),
  Line: ({ connectNulls }: { connectNulls: boolean }) =>
    h("span", { "data-connect-nulls": String(connectNulls) }),
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
}));
import Certifications, {
  sin01ShouldGuardLink,
  Sin01OverviewCards,
} from "../client/src/pages/Certifications";
import { Sin01EedPanel } from "../client/src/components/certifications/Sin01EedPanel";
import { Sin01LeedPanel } from "../client/src/components/certifications/Sin01LeedPanel";
import { Sin01CelePanel } from "../client/src/components/certifications/Sin01CelePanel";
import { Sin01CheckPanel } from "../client/src/components/certifications/Sin01CheckPanel";
import {
  Sin01EvidencePanel,
  sin01EvidenceFileValid,
} from "../client/src/components/certifications/Sin01EvidencePanel";
import {
  sin01AnnualDisplay,
  sin01WorkingCsv,
} from "../client/src/components/certifications/Sin01Common";
import {
  sin01FieldLabels,
  sin01T,
  sin01Number,
} from "../client/src/lib/sin01-certifications-text";
function workspace(state = emptySin01State(), revision = 0): Sin01Workspace {
  return {
    projectId: 12,
    projectCode: "SIN01",
    year: new Date().getFullYear(),
    revision,
    canEdit: true,
    updatedAt: revision ? Date.now() : null,
    updatedBy: revision ? "Editor" : null,
    state,
  };
}
function props(state = emptySin01State()) {
  return { state, language: "en" as const, disabled: false, onChange: vi.fn() };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.project = { id: 12, code: "SIN01", active: 1 };
  mocks.language = "en";
  mocks.queryData = workspace();
  mocks.queryError = false;
  mocks.refetch.mockResolvedValue({ data: mocks.queryData });
  mocks.save.mockImplementation(
    async (input: { state: Sin01State; expectedRevision: number }) =>
      workspace(input.state, input.expectedRevision + 1)
  );
  mocks.upload.mockResolvedValue(workspace());
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("SIN01 dedicated UI", () => {
  it("renders all three regime views in PT and EN without illustrative seeds", () => {
    for (const language of ["pt", "en"] as const) {
      const state = emptySin01State();
      const onChange = vi.fn();
      const view = render(
        h(
          "div",
          null,
          h(Sin01OverviewCards, { state, language, onSelect: vi.fn() }),
          h(Sin01EedPanel, {
            state,
            language,
            disabled: false,
            onChange,
            year: 2026,
          }),
          h(Sin01LeedPanel, { state, language, disabled: false, onChange }),
          h(Sin01CelePanel, {
            state,
            language,
            disabled: false,
            onChange,
            year: 2026,
          })
        )
      );
      expect(screen.getByTestId("sin01-eed-panel")).toBeTruthy();
      expect(screen.getByTestId("sin01-leed-panel")).toBeTruthy();
      expect(screen.getByTestId("sin01-cele-panel")).toBeTruthy();
      expect(view.container.textContent).toContain(
        sin01T(language)("guideSimulation")
      );
      expect(view.container.textContent).toContain(
        sin01T(language)("noGenerators")
      );
      expect(view.container.textContent).not.toMatch(
        /8[ ,.]400|2[,.]7 tCO|68\/100|SIRAPA|30 abril/
      );
      expect(
        sin01MonthlyFields.every(
          k => !!sin01FieldLabels[k][language === "en" ? 1 : 0]
        )
      ).toBe(true);
      view.unmount();
    }
  });
  it("withholds annual metrics until all twelve paired months and separates freshwater", () => {
    const state = emptySin01State();
    state.months[0] = {
      ...state.months[0],
      totalKwh: 120,
      itKwh: 100,
      waterM3: 9,
      seawaterM3: 9,
      renewableKwh: 120,
      reusedHeatKwh: 12,
    };
    expect(sin01AnnualDisplay(state).pue).toBeNull();
    expect(sin01AnnualDisplay(state).freshWaterWue).toBeNull();
    state.months = state.months.map(m => ({
      ...m,
      totalKwh: 120,
      itKwh: 100,
      waterM3: 9,
      freshWaterM3: 0,
      potableWaterM3: null,
      renewableKwh: 120,
      reusedHeatKwh: 12,
    }));
    const values = sin01AnnualDisplay(state);
    expect(values.pue).toBeCloseTo(1.2);
    expect(values.freshWaterWue).toBe(0);
    expect(values.wue).toBe(90);
    expect(values.ref).toBe(1);
    const view = render(h(Sin01EedPanel, { ...props(state), year: 2026 }));
    expect(view.container.textContent).toContain("100");
    expect(screen.getByTestId("x-axis")).toBeTruthy();
    expect(screen.getByTestId("y-axis")).toBeTruthy();
    expect(
      view.container.querySelector('[data-connect-nulls="false"]')
    ).toBeTruthy();
  });
  it("updates monthly fields with null for blanks and provides twelve coverage slots", () => {
    const p = props();
    render(h(Sin01EedPanel, { ...p, year: 2026 }));
    const field = screen.getByLabelText("Total site energy (kWh)");
    fireEvent.change(field, { target: { value: "125" } });
    expect(p.onChange.mock.lastCall?.[0].months[0].totalKwh).toBe(125);
    expect(screen.getAllByRole("button", { name: /· No data/ })).toHaveLength(
      12
    );
    expect(screen.getByLabelText("Freshwater (m³)")).toBeTruthy();
    expect(screen.getByLabelText("Potable water (m³)")).toBeTruthy();
  });
  it("keeps score unknown categories and local what-if simulation independent", () => {
    const p = props();
    p.state.leedScores.energy = 12;
    render(h(Sin01LeedPanel, p));
    expect(
      screen.getAllByText("Partial sum — not a final score").length
    ).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Energy / 33"), {
      target: { value: "30" },
    });
    expect(p.onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("System version"), {
      target: { value: "v5" },
    });
    expect(p.onChange.mock.lastCall?.[0].installation.leedVersion).toBe("v5");
  });
  it("does not reuse v4.1 scores when v5 selected", () => {
    const p = props();
    p.state.installation.leedVersion = "v5";
    p.state.leedScores.energy = 33;
    render(h(Sin01LeedPanel, p));
    expect(screen.getByText(/v4.1 points are retained/)).toBeTruthy();
    expect(screen.queryByLabelText("Energy / 33")).toBeNull();
  });
  it("requires uploaded evidence for validated checklist status", () => {
    const p = props();
    const view = render(h(Sin01CheckPanel, { ...p, regime: "eed" }));
    fireEvent.click(screen.getByText("Meters & 12 months of readings"));
    const status = screen.getAllByLabelText("Status")[0] as HTMLSelectElement;
    expect(
      status
        .querySelector('option[value="validated"]')
        ?.hasAttribute("disabled")
    ).toBe(true);
    view.unmount();
    p.state.evidence.push({
      id: "pdf-1",
      title: "Meter report",
      fileKey: "sin01-certifications/12/2026/report.pdf",
      filename: "report.pdf",
      mimeType: "application/pdf",
      createdAt: Date.now(),
      createdBy: 1,
    });
    p.state.checks[0].evidenceIds = ["pdf-1"];
    render(h(Sin01CheckPanel, { ...p, regime: "eed" }));
    fireEvent.click(screen.getByText("Meters & 12 months of readings"));
    expect(
      (screen.getAllByLabelText("Status")[0] as HTMLSelectElement)
        .querySelector('option[value="validated"]')
        ?.hasAttribute("disabled")
    ).toBe(false);
  });
  it("adds an empty generator and refuses automatic HVO zero without evidence", () => {
    const p = props();
    render(h(Sin01CelePanel, { ...p, year: 2026 }));
    fireEvent.click(screen.getByRole("button", { name: "Add generator" }));
    const state = p.onChange.mock.lastCall?.[0] as Sin01State;
    expect(state.generators[0].electricKw).toBeNull();
    expect(state.generators[0].efficiency).toBeNull();
    fireEvent.click(screen.getByText("Add batch", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Fuel"), {
      target: { value: "hvo" },
    });
    expect(
      (
        screen.getByLabelText(
          "Zero-rating confirmed for this batch"
        ) as HTMLInputElement
      ).disabled
    ).toBe(true);
  });
  it("exports every monthly field with explicit blanks rather than zeros", () => {
    const state = emptySin01State();
    const csv = sin01WorkingCsv(state, 2026);
    expect(csv.split("\r\n")).toHaveLength(14);
    for (const key of sin01MonthlyFields) expect(csv).toContain(key);
    expect(csv).toContain('"SIN01","2026","1","",""');
    expect(sin01Number(null, "en")).toBe("—");
  });
  it("uploads a real selected file and exposes the private original link", async () => {
    const onUpload = vi.fn(async () => undefined);
    const evidence = [
      {
        id: "pdf-1",
        title: "Report",
        fileKey: "sin01-certifications/12/2026/report.pdf",
        filename: "report.pdf",
        mimeType: "application/pdf",
        createdAt: Date.now(),
        createdBy: 1,
      },
    ];
    render(
      h(Sin01EvidencePanel, {
        evidence,
        language: "en",
        disabled: false,
        uploading: false,
        onUpload,
      })
    );
    const file = new File(["%PDF-test"], "actual.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(screen.getByLabelText("Choose file"), {
      target: { files: [file] },
    });
    fireEvent.change(screen.getByLabelText("Document title"), {
      target: { value: "Verification" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload evidence" }));
    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith(file, "Verification")
    );
    expect(
      screen
        .getByRole("link", { name: "Open / download original" })
        .getAttribute("href")
    ).toBe("/api/storage/object/sin01-certifications/12/2026/report.pdf");
    expect(
      sin01EvidenceFileValid({ size: 6 * 1024 * 1024, type: "application/pdf" })
    ).toBe(false);
  });
  it("does not treat CSV/blob downloads as guarded navigation", () => {
    const anchor = document.createElement("a");
    anchor.href = "blob:https://example.com/export";
    anchor.download = "report.csv";
    expect(
      sin01ShouldGuardLink(anchor, "https://example.com/certifications")
    ).toBe(false);
    anchor.removeAttribute("download");
    anchor.href = "https://example.com/dashboard";
    expect(
      sin01ShouldGuardLink(anchor, "https://example.com/certifications")
    ).toBe(true);
  });
  it("persists edits through tRPC with revision and retains draft on error/refetch", async () => {
    const view = render(h(Certifications));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("tab", { name: "EED" }));
    fireEvent.change(screen.getByLabelText("Total site energy (kWh)"), {
      target: { value: "145" },
    });
    mocks.save.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Your draft has been retained"
      )
    );
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      projectId: 12,
      expectedRevision: 0,
    });
    mocks.queryData = workspace(emptySin01State(), 5);
    view.rerender(h(Certifications));
    expect(
      (screen.getByLabelText("Total site energy (kWh)") as HTMLInputElement)
        .value
    ).toBe("145");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
    expect(
      (screen.getByLabelText("Total site energy (kWh)") as HTMLInputElement)
        .value
    ).toBe("145");
  });
  it("guards year change/unload while dirty and suppresses cross-project query", async () => {
    const view = render(h(Certifications));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "EED" })).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("tab", { name: "EED" }));
    fireEvent.change(screen.getByLabelText("Total site energy (kWh)"), {
      target: { value: "200" },
    });
    vi.mocked(window.confirm).mockReturnValue(false);
    const yearSelect = screen.getByLabelText("Data year") as HTMLSelectElement;
    const original = yearSelect.value;
    fireEvent.change(yearSelect, {
      target: { value: String(Number(original) - 1) },
    });
    expect(yearSelect.value).toBe(original);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    mocks.project = { id: 13, code: "SIN02", active: 1 };
    view.rerender(h(Certifications));
    expect(screen.getByText(/does not aggregate/)).toBeTruthy();
    expect(mocks.query.mock.lastCall?.[1]).toMatchObject({ enabled: false });
    expect(mocks.setProject).toHaveBeenCalledWith(12);
  });
  it("preserves pending batch fields when fuel and factor change", () => {
    const p = props();
    p.state.generators.push({
      id: "gen-1",
      name: "G1",
      model: "",
      electricKw: null,
      thermalKw: null,
      efficiency: null,
      exclusivelyBiomass: false,
      lastReadingDate: "",
      testHours: null,
      emergencyHours: null,
      remainingTests: null,
      testDurationHours: null,
      litresPerHour: null,
      pessimisticEmergencyHours: null,
      note: "",
    });
    const transient = vi.fn();
    render(
      h(Sin01CelePanel, { ...p, year: 2026, onTransientDirty: transient })
    );
    fireEvent.click(screen.getByText("Add batch", { selector: "summary" }));
    const selects = screen.getAllByLabelText("Generator inventory");
    fireEvent.change(selects[0], { target: { value: "gen-1" } });
    fireEvent.change(screen.getByLabelText("Quantity (L)"), {
      target: { value: "420" },
    });
    fireEvent.change(screen.getByLabelText("Fuel"), {
      target: { value: "hvo" },
    });
    fireEvent.change(screen.getByLabelText("Approved factor (kgCO₂/L)"), {
      target: { value: "2.1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add batch" }));
    const next = p.onChange.mock.lastCall?.[0] as Sin01State;
    expect(next.fuelBatches[0]).toMatchObject({
      generatorId: "gen-1",
      litres: 420,
      fuel: "hvo",
      factorKgCo2PerLitre: 2.1,
      zeroRatedConfirmed: false,
    });
    expect(transient).toHaveBeenCalledWith(true);
  });
  it("shows a persistent revision conflict without overwriting the local edit", async () => {
    render(h(Certifications));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "EED" })).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("tab", { name: "EED" }));
    fireEvent.change(screen.getByLabelText("Total site energy (kWh)"), {
      target: { value: "190" },
    });
    mocks.save.mockRejectedValueOnce({ data: { code: "CONFLICT" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Someone else changed this year"
      )
    );
    expect(
      (screen.getByLabelText("Total site energy (kWh)") as HTMLInputElement)
        .value
    ).toBe("190");
  });
  it("read-only workspace disables persisted controls", async () => {
    mocks.queryData = { ...workspace(), canEdit: false };
    render(h(Certifications));
    await waitFor(() => expect(screen.getByText("Read only")).toBeTruthy());
    expect(
      (
        screen.getByRole("button", {
          name: "Save changes",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });
});
