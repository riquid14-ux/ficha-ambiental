// @vitest-environment jsdom
import React, { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  emptySin01State,
  type Sin01State,
} from "../shared/sin01-certifications";
const mock = vi.hoisted(() => ({
  state: null as Sin01State | null,
  save: vi.fn(),
  language: "en" as "pt" | "en",
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      sin01Certifications: {
        workspace: { invalidate: vi.fn(), setData: vi.fn() },
      },
    }),
    sin01Certifications: {
      workspace: {
        useQuery: () => ({
          data: {
            projectId: 1,
            projectCode: "SIN01",
            year: new Date().getFullYear(),
            revision: 0,
            canEdit: true,
            updatedAt: null,
            updatedBy: null,
            state: mock.state,
          },
          isError: false,
          refetch: vi.fn(),
        }),
      },
      save: { useMutation: () => ({ mutateAsync: mock.save }) },
      uploadEvidence: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
  },
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: { id: 1, code: "SIN01", active: 1 },
    loading: false,
    setActiveProjectId: vi.fn(),
  }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mock.language }),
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
    h("div", null, children),
  XAxis: () => null,
  YAxis: () => null,
  Line: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
}));
import Certifications from "../client/src/pages/Certifications";
import { Sin01EedGuideBar } from "../client/src/components/certifications/Sin01EedGuideBar";
import { Sin01OverviewCards } from "../client/src/components/certifications/Sin01OverviewCards";
import { Sin01ReadinessPanel } from "../client/src/components/certifications/Sin01ReadinessPanel";
import { Sin01EedPanel } from "../client/src/components/certifications/Sin01EedPanel";
import { Sin01CheckPanel } from "../client/src/components/certifications/Sin01CheckPanel";
import {
  sin01Months,
  sin01T,
} from "../client/src/lib/sin01-certifications-text";
const doc = {
  id: "fixture",
  title: "Fixture certificate",
  filename: "fixture.pdf",
  fileKey: "sin01-certifications/1/2026/fixture.pdf",
  mimeType: "application/pdf",
  createdBy: 1,
  createdAt: Date.UTC(2026, 0, 1),
};
beforeEach(() => {
  mock.state = emptySin01State();
  mock.language = "en";
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("SIN01 certifications upgrade UI", () => {
  it("withholds EED labels until twelve valid paired months, without fabricating zero freshwater", () => {
    const state = emptySin01State();
    state.months.forEach(m => {
      m.totalKwh = 120;
      m.itKwh = 100;
      m.seawaterM3 = 5;
    });
    const view = render(
      h(Sin01EedGuideBar, { state, metric: "wue", language: "en" })
    );
    expect(view.container.querySelector('[aria-current="true"]')).toBeNull();
    expect(screen.getByText(/No annual label/)).toBeTruthy();
    state.months.forEach(m => {
      m.freshWaterM3 = 0;
    });
    view.rerender(
      h(Sin01EedGuideBar, { state, metric: "wue", language: "en" })
    );
    expect(
      view.container.querySelector('[aria-current="true"]')?.textContent
    ).toContain("A");
    expect(view.container.textContent).toContain("0 L/kWh · 12/12");
    state.months[0].freshWaterM3 = null;
    view.rerender(
      h(Sin01EedGuideBar, { state, metric: "wue", language: "en" })
    );
    expect(view.container.querySelector('[aria-current="true"]')).toBeNull();
  });
  it("renders the PUE helper class and exposes existing thresholds with discrete-band explanation", () => {
    const state = emptySin01State();
    state.months.forEach(m => {
      m.totalKwh = 125;
      m.itKwh = 100;
    });
    const view = render(
      h(Sin01EedGuideBar, { state, metric: "pue", language: "en" })
    );
    expect(
      view.container.querySelector('[aria-current="true"]')?.textContent
    ).toContain("B");
    expect(screen.getByText("Indicative class: B")).toBeTruthy();
    fireEvent.click(screen.getByText("Existing guide thresholds · PUE"));
    expect(view.container.textContent).toContain("> 1.15 · ≤ 1.25");
    expect(view.container.textContent).toContain(
      "not a linear scale or an official European label"
    );
  });
  it("offers targeted missing-month selection without changing draft data", () => {
    const state = emptySin01State();
    const onSelectMonth = vi.fn();
    const view = render(
      h(Sin01EedGuideBar, {
        state,
        metric: "pue",
        language: "pt",
        onSelectMonth,
      })
    );
    fireEvent.click(screen.getByText("Limiares existentes no guia · PUE"));
    fireEvent.click(screen.getByRole("button", { name: sin01Months("pt")[2] }));
    expect(onSelectMonth).toHaveBeenCalledWith(3);
    expect(state.months[2].totalKwh).toBeNull();
    view.unmount();
  });
  it("routes missing-month drilldown into the actual editor while retaining no unsaved mutation", async () => {
    const onChange = vi.fn();
    render(
      h(Sin01EedPanel, {
        state: emptySin01State(),
        year: 2026,
        language: "en",
        disabled: false,
        onChange,
      })
    );
    const bar = screen.getByTestId("sin01-guide-pue");
    fireEvent.click(within(bar).getByText("Existing guide thresholds · PUE"));
    fireEvent.click(
      within(bar).getByRole("button", { name: sin01Months("en")[7] })
    );
    expect(
      screen.getByText(`Monthly record · ${sin01Months("en")[7]} 2026`)
    ).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement?.id).toBe("sin01-month-editor")
    );
    expect(onChange).not.toHaveBeenCalled();
  });
  it("provides distinct card actions/documents/detail routes without nested buttons", () => {
    const onInspect = vi.fn(),
      onSelect = vi.fn(),
      onAction = vi.fn();
    const view = render(
      h(Sin01OverviewCards, {
        state: emptySin01State(),
        language: "en",
        year: 2026,
        onInspect,
        onSelect,
        onAction,
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "LEED · Linked documents" })
    );
    expect(onInspect).toHaveBeenCalledWith("leed", "documents");
    fireEvent.click(screen.getByRole("button", { name: "CELE · Actions" }));
    expect(onInspect).toHaveBeenCalledWith("cele", "actions");
    fireEvent.click(screen.getByRole("button", { name: "EED · View details" }));
    expect(onSelect).toHaveBeenCalledWith("eed");
    fireEvent.click(
      within(screen.getByRole("article", { name: "EED" })).getByRole("button", {
        name: /Prepare & submit DGEG report|Meters & 12 months of readings/,
      })
    );
    expect(onAction.mock.lastCall?.[0]).toBe("eed");
    expect(view.container.querySelector("button button")).toBeNull();
  });
  it("uses only already-linked private documents and preserves LEED version and validity uncertainty", () => {
    const state = emptySin01State();
    state.evidence = [
      doc,
      { ...doc, id: "notlinked", title: "Unlinked fixture" },
    ];
    state.installation.leedVersion = "v5";
    state.installation.officialCertificateEvidenceId = doc.id;
    const before = JSON.stringify(state);
    const view = render(
      h(Sin01ReadinessPanel, {
        state,
        regime: "leed",
        year: 2026,
        language: "en",
        onSelectAction: vi.fn(),
      })
    );
    expect(view.container.textContent).toContain("LEED O+M v5");
    expect(view.container.textContent).toContain(
      "Official validity is not recorded"
    );
    expect(view.container.textContent).not.toContain("Unlinked fixture");
    const link = screen.getByRole("link", {
      name: "Open / download original · Fixture certificate",
      hidden: true,
    });
    expect(link.getAttribute("href")).toBe(
      "/api/storage/object/sin01-certifications/1/2026/fixture.pdf"
    );
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(JSON.stringify(state)).toBe(before);
  });
  it("keeps expired CELE validity visible and links pending checks directly", () => {
    const state = emptySin01State();
    state.installation.ceaScope = "in_scope";
    state.installation.tegeeExpiry = "2000-01-01";
    const onSelectAction = vi.fn();
    const view = render(
      h(Sin01ReadinessPanel, {
        state,
        regime: "cele",
        year: 2026,
        language: "pt",
        onSelectAction,
      })
    );
    expect(view.container.textContent).toContain("2000-01-01");
    expect(view.container.textContent).toContain(
      "Validade TEGEE registada ultrapassada"
    );
    fireEvent.click(screen.getByText("Ações (7/7)"));
    fireEvent.click(
      screen.getByRole("button", {
        name: /Rever \/ editar ações · Validar enquadramento/,
      })
    );
    expect(onSelectAction).toHaveBeenCalledWith("cele-scope");
  });
  it("renders calculated preparation and document explanations in both languages and theme wrappers", () => {
    for (const language of ["pt", "en"] as const) {
      const t = sin01T(language);
      for (const theme of ["light", "dark"]) {
        const view = render(
          h(
            "div",
            { className: `${theme} sin01-certifications` },
            h(Sin01ReadinessPanel, {
              state: emptySin01State(),
              regime: "eed",
              year: 2026,
              language,
              onSelectAction: vi.fn(),
            })
          )
        );
        expect(view.container.textContent).toContain(t("readinessHelp"));
        expect(view.container.textContent).toContain(t("noLinkedDocuments"));
        expect(view.container.textContent).not.toContain("undefined");
        view.unmount();
      }
    }
  });
  it("opens and focuses the actual linked-document and check drilldowns without saving", async () => {
    render(h(Certifications));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "LEED · Linked documents" })
      ).toBeTruthy()
    );
    fireEvent.click(
      screen.getByRole("button", { name: "LEED · Linked documents" })
    );
    await waitFor(() =>
      expect(
        (document.getElementById("sin01-documents-leed") as HTMLDetailsElement)
          .open
      ).toBe(true)
    );
    expect(
      screen.getByRole("tab", { name: "LEED" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(document.activeElement?.textContent).toBe("Linked documents (0)");
    fireEvent.click(screen.getByRole("button", { name: "EED · Actions" }));
    await waitFor(() =>
      expect(
        (document.getElementById("sin01-actions-eed") as HTMLDetailsElement)
          .open
      ).toBe(true)
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Review / edit actions · Meters & 12 months of readings",
      })
    );
    await waitFor(() =>
      expect(
        (
          document.getElementById(
            "sin01-check-eed-measurements"
          ) as HTMLDetailsElement
        ).open
      ).toBe(true)
    );
    expect(document.activeElement?.textContent).toContain(
      "Meters & 12 months of readings"
    );
    expect(mock.save).not.toHaveBeenCalled();
  });
  it("moves between local tabs with arrows, Home and End without saving", async () => {
    render(h(Certifications));
    const overview = await screen.findByRole("tab", { name: "Overview" });
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    const eed = screen.getByRole("tab", { name: "EED" });
    expect(eed.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(eed);
    fireEvent.keyDown(eed, { key: "End" });
    expect(
      screen.getByRole("tab", { name: "CELE" }).getAttribute("aria-selected")
    ).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "CELE" }), {
      key: "Home",
    });
    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(mock.save).not.toHaveBeenCalled();
  });
  it("shows missing expected actions in read-only check panels and keeps inputs disabled", () => {
    const state = emptySin01State();
    state.checks = [];
    render(
      h(Sin01CheckPanel, {
        state,
        regime: "eed",
        language: "en",
        disabled: true,
        onChange: vi.fn(),
      })
    );
    expect(screen.getByText("Meters & 12 months of readings")).toBeTruthy();
    expect(
      (screen.getAllByLabelText("Status")[0] as HTMLSelectElement).closest(
        "fieldset"
      )?.disabled
    ).toBe(true);
  });
});
